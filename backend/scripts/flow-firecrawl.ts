/**
 * Recorrido REAL de punta a punta (consume créditos de Firecrawl). Hace lo mismo que la interfaz:
 * - búsqueda progresiva (NDJSON) en modo rápido o ampliado;
 * - verificación ANTICIPADA de fichas con el mismo planificador (shared/src/verify/plan.ts), mientras
 *   la búsqueda sigue en curso;
 * - la primera recomendación se considera lista con la misma regla que el asistente
 *   (mejores fichas revisadas, o 20 s después de terminar, o el límite global).
 *
 * Mide: primer producto, primera recomendación con fichas revisadas, búsqueda completa, verificación completa,
 * tiendas consultadas, productos pertinentes, accesorios entre las 3 primeras y créditos (llamadas a Firecrawl
 * y, si la API lo informa, `creditsUsed`).
 *
 * Uso: npm run flow:firecrawl -w backend -- salida.json [--extended] "consulta 1" "ampliada:consulta 2"
 * (el prefijo `ampliada:` usa la búsqueda ampliada solo en esa consulta, en el mismo servidor y con su caché).
 */
import { writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import {
  assessPriceCheck,
  classifyListing,
  DEFAULT_VERIFY_PLAN,
  findMerchantByUrl,
  nextToVerify,
  parseQuery,
  rankProducts,
  topSettled,
  type PriceCheckResponse,
  type ProductResult,
  type ProductVerification,
  type SearchResponse,
  type SearchStreamEvent,
} from '@pausa/shared';
import { createApp } from '../src/app';
import { loadConfig } from '../src/config';

const config = { ...loadConfig(), demoMode: false };
if (!config.firecrawlApiKey) {
  console.error('Falta FIRECRAWL_API_KEY en backend/.env. No se ejecutó ninguna solicitud.');
  process.exit(1);
}
const args = process.argv.slice(2);
const out = args.shift();
const defaultScope = args.includes('--extended') ? 'extended' : 'quick';
const queries = args.filter((a) => !a.startsWith('--'));
if (!out || !queries.length) {
  console.error('Uso: flow-firecrawl.ts salida.json [--extended] "consulta" ["consulta" ...]');
  process.exit(1);
}

// Contador de créditos: cada llamada a Firecrawl, y lo que la API informe como `creditsUsed`.
const credits = { search: 0, scrape: 0, reported: 0 };
const counting = (async (input: string | URL | Request, init?: RequestInit) => {
  const res = await fetch(input, init);
  const path = new URL(String(input)).pathname;
  if (path === '/v2/search') credits.search++;
  if (path === '/v2/scrape') credits.scrape++;
  try {
    const j = (await res.clone().json()) as { creditsUsed?: number; data?: { metadata?: { creditsUsed?: number }; creditsUsed?: number } };
    const cu = j?.data?.metadata?.creditsUsed ?? j?.data?.creditsUsed ?? j?.creditsUsed;
    if (typeof cu === 'number') credits.reported += cu;
  } catch {
    /* respuesta sin JSON */
  }
  return res;
}) as typeof fetch;

const server = createApp(config, { fetchImpl: counting }).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
const post = (path: string, body: unknown) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

const PLAN = { ...DEFAULT_VERIFY_PLAN, top: config.autoVerifyTop || 3 };
const CONCURRENCY = 3;
const AFTER_DONE_MS = 20_000;

const runs = [];
for (const raw of queries) {
  const scope = raw.startsWith('ampliada:') ? 'extended' : defaultScope;
  const query = raw.replace(/^ampliada:/, '').trim();
  const CAP_MS = (scope === 'extended' ? config.searchExtendedDeadlineMs : config.searchDeadlineMs) + 5_000;
  credits.search = credits.scrape = credits.reported = 0;
  const parsed = parseQuery(query);
  const criteria = { query: parsed.productTerm || query, budgetMax: parsed.budgetMax, requiredFeatures: parsed.requiredFeatures, preferences: parsed.preferences };
  let products: ProductResult[] = [];
  const verifications: Record<string, ProductVerification> = {};
  const checks: Record<string, PriceCheckResponse | string> = {};
  const attempted = new Set<string>();
  const outliersAttempted = new Set<string>();
  const finished = new Set<string>();
  const rank = () => rankProducts(products, { ...criteria, verifications });
  let inflight = 0;
  let done = false;
  let response: SearchResponse | null = null;
  let error: string | null = null;
  const t0 = Date.now();
  const marks: { firstProduct: number | null; verifyStart: number | null; firstRecommendation: number | null; searchDone: number | null; verifyDone: number | null } = { firstProduct: null, verifyStart: null, firstRecommendation: null, searchDone: null, verifyDone: null };
  let presented: string[] = [];
  let presentedWhileLoading = false;
  const verifyPromises: Promise<void>[] = [];

  const verifyOne = async (p: ProductResult) => {
    if (!p.productUrl || !findMerchantByUrl(p.productUrl)) {
      checks[p.id] = 'comercio fuera del registro: pendiente';
      verifications[p.id] = { state: 'pending', label: 'Pendiente', detail: '', checkedAt: '', pagePrice: null, checks: {} as never };
      return;
    }
    const cr = await post('/products/verify-price', { url: p.productUrl, expectedPrice: p.price });
    const c = (await cr.json()) as PriceCheckResponse & { error?: { code: string } };
    if (!cr.ok) {
      checks[p.id] = `error ${c.error?.code ?? cr.status}: pendiente`;
      verifications[p.id] = { state: 'pending', label: 'Pendiente', detail: '', checkedAt: '', pagePrice: null, checks: {} as never };
      return;
    }
    checks[p.id] = c;
    verifications[p.id] = assessPriceCheck(p, c);
    products = products.map((x) => (x.id === p.id && c.status === 'different' && c.pagePrice !== null ? { ...x, price: c.pagePrice } : x.id === p.id && c.availability !== 'unknown' ? { ...x, availability: c.availability } : x));
  };

  // Mismo ciclo que la interfaz: cada cambio puede habilitar nuevas revisiones.
  const tick = () => {
    const ranked = rank();
    const plan = nextToVerify({ ranked, attempted, outliersAttempted, searchDone: done, finishedStores: finished.size }, PLAN);
    const todo = [...plan.ids.map((id) => ({ id, outlier: false })), ...plan.outliers.map((id) => ({ id, outlier: true }))].slice(0, Math.max(0, CONCURRENCY - inflight));
    for (const { id, outlier } of todo) {
      attempted.add(id);
      if (outlier) outliersAttempted.add(id);
      marks.verifyStart ??= Date.now() - t0;
      inflight++;
      const p = products.find((x) => x.id === id)!;
      verifyPromises.push(
        verifyOne(p)
          .catch(() => void (verifications[id] = { state: 'pending', label: 'Pendiente', detail: '', checkedAt: '', pagePrice: null, checks: {} as never }))
          .finally(() => {
            inflight--;
            tick();
          }),
      );
    }
    // Primera recomendación: misma regla que el asistente.
    if (marks.firstRecommendation === null) {
      const elapsed = Date.now() - t0;
      const ready = topSettled(rank(), PLAN.top, done) || (done && marks.searchDone !== null && elapsed - marks.searchDone >= AFTER_DONE_MS) || (elapsed >= CAP_MS && rank().some((r) => !r.excludedReason));
      if (ready && rank().length) {
        marks.firstRecommendation = elapsed;
        presentedWhileLoading = !done;
        presented = rank().filter((r) => !r.excludedReason).slice(0, 3).map((r) => r.product.id);
      }
    }
  };
  const ticker = setInterval(tick, 500);

  const res = await post('/products/search/stream', { query, budgetMax: parsed.budgetMax, requiredFeatures: parsed.requiredFeatures, preferences: parsed.preferences, scope });
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done: end } = await reader.read();
    if (end) break;
    buf += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      const e = JSON.parse(line) as SearchStreamEvent;
      if (e.type === 'product') {
        marks.firstProduct ??= Date.now() - t0;
        if (!products.some((x) => x.id === e.product.id)) products.push(e.product);
      }
      if (e.type === 'source') finished.add(e.source.url);
      if (e.type === 'done') {
        response = e.response;
        done = true;
        marks.searchDone = Date.now() - t0;
        for (const p of e.response.products) if (!products.some((x) => x.id === p.id)) products.push(p);
      }
      if (e.type === 'error') {
        error = e.message;
        done = true;
        marks.searchDone = Date.now() - t0;
      }
      tick();
    }
  }
  // Esperar a que termine la verificación (y a la regla de la primera recomendación).
  while (inflight > 0 || marks.firstRecommendation === null) {
    tick();
    if (inflight === 0 && marks.firstRecommendation === null && !rank().length) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  await Promise.allSettled(verifyPromises);
  marks.verifyDone = Date.now() - t0;
  clearInterval(ticker);

  if (error && !products.length) {
    runs.push({ query, scope, error, credits: { ...credits } });
    console.log(`✗ ${query}: ${error}`);
    continue;
  }
  const final = rank().filter((r) => !r.excludedReason).slice(0, 3);
  const r = response as SearchResponse | null;
  const run = {
    query,
    scope,
    marksMs: marks,
    serverTimings: r?.timings ?? null,
    stores: {
      consulted: r?.sources.filter((s) => !s.deferred || s.status === 'failed').length ?? finished.size,
      ok: r?.sources.filter((s) => s.status === 'ok').length ?? null,
      deferred: r?.sources.filter((s) => s.deferred && s.status === 'skipped').map((s) => s.merchantName) ?? [],
      notInTime: r?.sources.filter((s) => s.deferred && s.status === 'failed').map((s) => s.merchantName) ?? [],
      detail: r?.sources.map((s) => `${s.merchantName}: ${s.status}${s.durationMs !== null ? ` ${Math.round(s.durationMs / 100) / 10} s` : ''}${s.reason ? ` (${s.reason})` : ''}`) ?? [],
    },
    products: products.length,
    relevant: rank().filter((x) => !x.excludedReason).length,
    excludedByKind: rank().filter((x) => x.kind && x.kind !== 'main' && x.kind !== 'refurbished' && x.excludedReason).map((x) => `${x.kind}: ${x.product.title}`),
    top3Kinds: final.map((x) => classifyListing(x.product.title, criteria.query).kind),
    checked: attempted.size,
    presentedWhileLoading,
    changedAfterPresent: final.map((x) => x.product.id).filter((id) => !presented.includes(id)).length,
    credits: { ...credits, estimated: credits.scrape + credits.search * 2 },
    top: final.map((x) => ({ title: x.product.title, store: x.product.merchant.name, price: x.product.price, verification: x.verification?.state ?? 'sin revisar', notices: x.notices })),
    all: products.map((p) => `${p.merchant.name} · ${p.price ?? '—'} · ${p.title}`),
  };
  runs.push(run);
  const s = (ms: number | null) => (ms === null ? '—' : `${(ms / 1000).toFixed(1)} s`);
  console.log(
    `✓ [${scope}] ${query}: ${run.products} productos (${run.relevant} pertinentes) · primer producto ${s(marks.firstProduct)} · primera recomendación ${s(marks.firstRecommendation)}${presentedWhileLoading ? ' (preliminar)' : ''} · búsqueda ${s(marks.searchDone)} · fichas ${s(marks.verifyDone)} · ${run.stores.ok} tiendas con respuesta${run.stores.deferred.length ? ` · para la ampliada: ${run.stores.deferred.join(', ')}` : ''}${run.stores.notInTime.length ? ` · sin respuesta a tiempo: ${run.stores.notInTime.join(', ')}` : ''} · créditos ≈ ${run.credits.estimated} (${credits.scrape} scrape, ${credits.search} search${credits.reported ? `, informados ${credits.reported}` : ''})`,
  );
  for (const a of run.top) console.log(`   - ${a.title.slice(0, 60)} · ${a.store} · ${a.price ?? 'sin precio'} · ${a.verification}`);
}
writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), config: { defaultScope, retailTimeoutMs: config.retailTimeoutMs, retailExtendedTimeoutMs: config.retailExtendedTimeoutMs, deadlines: [config.searchDeadlineMs, config.searchExtendedDeadlineMs], concurrency: config.retailConcurrency, maxAgeMs: config.firecrawlMaxAgeMs, autoVerifyTop: config.autoVerifyTop }, runs }, null, 2));
server.close();
