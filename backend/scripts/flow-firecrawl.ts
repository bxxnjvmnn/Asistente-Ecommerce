/**
 * Recorrido REAL de punta a punta (consume créditos de Firecrawl: ≈ 7 por búsqueda + 1 por ficha nueva).
 * Igual que la interfaz: busca, ordena con el motor de recomendaciones y revisa la ficha de las 3 mejores
 * alternativas (hasta 5 si alguna sale agotada u otra variante). Registra tiempos y resultados.
 *
 * Uso: npm run flow:firecrawl -w backend -- salida.json "consulta 1" "consulta 2"
 */
import { writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { assessPriceCheck, findMerchantByUrl, parseQuery, rankProducts, type PriceCheckResponse, type ProductResult, type ProductVerification, type SearchResponse } from '@pausa/shared';
import { createApp } from '../src/app';
import { loadConfig } from '../src/config';

const config = { ...loadConfig(), demoMode: false };
if (!config.firecrawlApiKey) {
  console.error('Falta FIRECRAWL_API_KEY en backend/.env. No se ejecutó ninguna solicitud.');
  process.exit(1);
}
const [out, ...queries] = process.argv.slice(2);
if (!out || !queries.length) {
  console.error('Uso: flow-firecrawl.ts salida.json "consulta" ["consulta" ...]');
  process.exit(1);
}

const server = createApp(config).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
const post = (path: string, body: unknown) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

const TOP = config.autoVerifyTop;
const runs = [];
for (const query of queries) {
  const parsed = parseQuery(query);
  const t0 = Date.now();
  const res = await post('/products/search', { query, budgetMax: parsed.budgetMax, requiredFeatures: parsed.requiredFeatures, preferences: parsed.preferences });
  const body = (await res.json()) as SearchResponse & { error?: { message: string } };
  if (!res.ok) {
    runs.push({ query, error: body.error?.message ?? res.status });
    console.log(`✗ ${query}: ${body.error?.message ?? res.status}`);
    continue;
  }
  let products: ProductResult[] = body.products;
  const verifications: Record<string, ProductVerification> = {};
  const checks: Record<string, PriceCheckResponse | string> = {};
  const criteria = { query: parsed.productTerm || query, budgetMax: parsed.budgetMax, requiredFeatures: parsed.requiredFeatures, preferences: parsed.preferences };
  const rank = () => rankProducts(products, { ...criteria, verifications });
  const before = rank().slice(0, 3).map((r) => r.product.id);
  const v0 = Date.now();
  const attempted = new Set<string>();
  while (attempted.size < TOP + 2) {
    const todo = rank().filter((r) => !r.excludedReason).slice(0, TOP).filter((r) => !attempted.has(r.product.id));
    if (!todo.length) break;
    for (const r of todo) attempted.add(r.product.id);
    await Promise.all(
      todo.map(async (r) => {
        const p = r.product;
        if (!p.productUrl || !findMerchantByUrl(p.productUrl)) {
          checks[p.id] = 'comercio fuera del registro: pendiente';
          return;
        }
        const cr = await post('/products/verify-price', { url: p.productUrl, expectedPrice: p.price });
        const c = (await cr.json()) as PriceCheckResponse & { error?: { code: string } };
        if (!cr.ok) {
          checks[p.id] = `error ${c.error?.code ?? cr.status}: pendiente`;
          return;
        }
        checks[p.id] = c;
        verifications[p.id] = assessPriceCheck(p, c);
        products = products.map((x) => (x.id === p.id && c.status === 'different' && c.pagePrice !== null ? { ...x, price: c.pagePrice } : x.id === p.id && c.availability !== 'unknown' ? { ...x, availability: c.availability } : x));
      }),
    );
  }
  const verifyMs = Date.now() - v0;
  const final = rank().slice(0, 3);
  const run = {
    query,
    products: body.products.length,
    timings: body.timings,
    clientTotalMs: Date.now() - t0,
    verifyMs,
    checked: attempted.size,
    topBefore: before,
    all: body.products.map((p) => `${p.merchant.name} · ${p.price ?? '—'} · ${p.title}`),
    topAfter: final.map((r) => ({ id: r.product.id, title: r.product.title, store: r.product.merchant.name, price: r.product.price, totalCost: r.totalCost, verification: r.verification?.state ?? (typeof checks[r.product.id] === 'string' ? checks[r.product.id] : 'sin revisar'), url: r.product.productUrl })),
    details: Object.fromEntries(Object.entries(checks).map(([id, c]) => [id, typeof c === 'string' ? c : { listingTitle: body.products.find((x) => x.id === id)?.title, listingPrice: body.products.find((x) => x.id === id)?.price, store: body.products.find((x) => x.id === id)?.merchant.name, status: c.status, pageFound: c.pageFound, pagePrices: c.pagePrices, availability: c.availability, pageTitle: c.pageTitle, pageModel: c.pageModel, pageSeller: c.pageSeller, cached: c.cached, state: verifications[id]?.state }])),
    sources: body.sources.map((s) => `${s.merchantName}: ${s.status}${s.durationMs !== null ? ` ${Math.round(s.durationMs / 100) / 10} s` : ''}${s.reason ? ` (${s.reason})` : ''}`),
  };
  runs.push(run);
  const t = body.timings;
  console.log(`✓ ${query}: ${run.products} productos · búsqueda web ${t?.searchMs ?? '—'} ms · primer producto ${t?.firstProductMs ?? '—'} ms · total ${t?.totalMs ?? '—'} ms · fichas revisadas ${run.checked} en ${verifyMs} ms`);
  for (const a of run.topAfter) console.log(`   - ${a.title.slice(0, 60)} · ${a.store} · ${a.price ?? 'sin precio'} · ${a.verification}`);
}
writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), config: { searchLimit: config.searchLimit, scrapeLimit: config.scrapeLimit, concurrency: config.scrapeConcurrency, maxAgeMs: config.firecrawlMaxAgeMs, autoVerifyTop: TOP }, runs }, null, 2));
server.close();
