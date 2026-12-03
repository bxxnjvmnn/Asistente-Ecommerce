import { RETAIL_SEARCH_SITES, retailSearchUrl, retailSitesFor } from '@pausa/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { listingRelevance } from '../src/services/normalization/listingParser';
import type { AppConfig } from '../src/config';
import { FirecrawlClient } from '../src/services/firecrawl/client';
import { FirecrawlProvider } from '../src/services/firecrawl/firecrawlProvider';
import { StoreStats } from '../src/services/search/storeStats';
import { mockFetch, SECRET, testConfig } from './helpers';

/**
 * Búsqueda directa en el buscador interno de las grandes cadenas (respuestas CONTROLADAS de Firecrawl).
 * Las URLs y los formatos se verificaron con Firecrawl real el 2026-12-03 (docs/FIRECRAWL.md §6.6).
 */

// Tarjetas como las de Paris (título "Smart TV…", nunca "televisor"): formato observado el 2026-12-03.
const card = (name: string, price: string, slug: string) => `[- ![Imagen de producto](https://img.paris.cl/${slug}.jpg)\\\\
\\\\
${name}\\\\
\\\\
${price}\\\\
\\\\
Agregar al carro](https://www.paris.cl/${slug}.html)`;
const PARIS_TV_MD = ['# Resultados para "televisor"', card('LED Smart TV 50\'\' 4K Crystal UHD U8000H 2026', '$289.990', 'smart-tv-50-u8000h-111111111'), card('QLED Smart TV 40\'\' FHD Q5FAA', '$199.990', 'qled-smart-tv-40-222222222'), card('Soporte de pared articulado', '$19.990', 'soporte-pared-333333333')].join('\n\n');

const page = (url: string, markdown: string) => ({ status: 200, json: { success: true, data: { markdown, metadata: { url, sourceURL: url, statusCode: 200 } } } });

function app(scrape: (url: string) => { status: number; json: unknown } | Promise<{ status: number; json: unknown }>, web: unknown[] = [], over: Partial<AppConfig> = {}) {
  const m = mockFetch((path, body) => (path === '/v2/search' ? { status: 200, json: { success: true, data: { web } } } : scrape(body.url)));
  const a = createApp(testConfig({ firecrawlApiKey: SECRET, demoMode: false, retailSearch: true, ...over }), { fetchImpl: m.fn });
  return { app: a, calls: m.calls };
}

const scrapedUrls = (calls: { path: string; body: any }[]) => calls.filter((c) => c.path === '/v2/scrape').map((c) => c.body.url as string);
const urlOf = (id: string, term: string) => retailSearchUrl(RETAIL_SEARCH_SITES.find((s) => s.merchantId === id)!, term);
const never = () => new Promise<never>(() => {});

describe('Búsqueda directa en grandes cadenas', () => {
  it('rápida (por defecto): 6 cadenas que suelen responder a tiempo; Lider y Hites quedan para la ampliada', async () => {
    const { app: a, calls } = app((url) => (url.includes('paris.cl') ? page(url, PARIS_TV_MD) : page(url, '# Sin resultados')));
    const res = await request(a).post('/api/products/search').send({ query: 'televisor' });
    expect(res.status).toBe(200);
    expect(calls.some((c) => c.path === '/v2/search')).toBe(false);
    const scraped = scrapedUrls(calls);
    expect(scraped).toHaveLength(6);
    expect(scraped).toContain('https://www.falabella.com/falabella-cl/search?Ntt=televisor');
    expect(scraped).not.toContain(urlOf('lider', 'televisor'));
    expect(scraped).not.toContain(urlOf('hites', 'televisor'));
    // Páginas de resultados: sin el formato `product` y con el tiempo de la búsqueda rápida.
    const body = calls.find((c) => c.body?.url?.includes('paris.cl'))!.body;
    expect(body.formats).toEqual(['markdown']);
    expect(body.timeout).toBe(35_000);
    const deferred = res.body.sources.filter((s: { deferred?: boolean }) => s.deferred).map((s: { merchantName: string }) => s.merchantName);
    expect(deferred.sort()).toEqual(['Hites', 'Lider']);
    expect(res.body.warnings.map((w: { code: string }) => w.code)).toContain('deferred_stores');
    expect(res.body.incomplete).toBe(false);
    const titles = res.body.products.map((p: { title: string }) => p.title);
    expect(titles).toEqual(expect.arrayContaining([expect.stringMatching(/Smart TV 50/), expect.stringMatching(/QLED Smart TV 40/)]));
    expect(titles).not.toContain('Soporte de pared articulado');
    // Una página "Sin resultados" no se convierte en un producto.
    expect(res.body.products.every((p: { merchant: { name: string } }) => p.merchant.name === 'Paris')).toBe(true);
    expect(res.body.products.find((p: { title: string }) => /U8000H/.test(p.title))).toMatchObject({ price: 289990, merchant: { name: 'Paris' } });
  });

  it('ampliada: las 8 cadenas de electrodomésticos, con más tiempo por tienda', async () => {
    const { app: a, calls } = app((url) => page(url, '# Sin resultados'));
    const res = await request(a).post('/api/products/search').send({ query: 'televisor', scope: 'extended' });
    expect(res.status).toBe(200);
    const scraped = scrapedUrls(calls);
    expect(new Set(scraped)).toEqual(new Set(retailSitesFor('electrodomesticos').sites.map((s) => retailSearchUrl(s, 'televisor'))));
    expect(calls.find((c) => c.body?.url?.includes('lider.cl'))!.body.timeout).toBe(65_000);
    expect(res.body.scope).toBe('extended');
  });

  it('ampliar después de la rápida: solo se gastan créditos en las tiendas que faltaban', async () => {
    const { app: a, calls } = app((url) => (url.includes('paris.cl') ? page(url, PARIS_TV_MD) : page(url, '# Sin resultados')));
    await request(a).post('/api/products/search').send({ query: 'televisor' });
    const before = scrapedUrls(calls).length;
    const res = await request(a).post('/api/products/search').send({ query: 'televisor', scope: 'extended' });
    const extra = scrapedUrls(calls).slice(before);
    // Paris ya devolvió productos en la rápida: no se vuelve a pedir. Lider y Hites sí.
    expect(extra).not.toContain(urlOf('paris', 'televisor'));
    expect(extra).toEqual(expect.arrayContaining([urlOf('lider', 'televisor'), urlOf('hites', 'televisor')]));
    expect(res.body.products.some((p: { title: string }) => /U8000H/.test(p.title))).toBe(true);
    expect(res.body.sources.find((s: { merchantName: string }) => s.merchantName === 'Paris').reason).toMatch(/sin costo/);
  });

  it('límite total: una tienda que no responde no retiene la búsqueda; lo demás se muestra y la tienda queda pendiente', async () => {
    const { app: a } = app((url) => (url.includes('paris.cl') ? page(url, PARIS_TV_MD) : url.includes('falabella.com') ? never() : page(url, '# Sin resultados')), [], { searchDeadlineMs: 400 });
    const t0 = Date.now();
    const res = await request(a).post('/api/products/search').send({ query: 'televisor' });
    expect(Date.now() - t0).toBeLessThan(2_000);
    expect(res.status).toBe(200);
    expect(res.body.products.length).toBeGreaterThan(0);
    expect(res.body.incomplete).toBe(true);
    expect(res.body.timings.deadlineHit).toBe(true);
    expect(res.body.sources.find((s: { merchantName: string }) => s.merchantName === 'Falabella')).toMatchObject({ status: 'failed', deferred: true, reason: expect.stringMatching(/búsqueda rápida/) });
  });

  it('una tienda con error no detiene a las demás y la búsqueda se marca incompleta', async () => {
    const { app: a } = app((url) => (url.includes('paris.cl') ? page(url, PARIS_TV_MD) : url.includes('lider.cl') ? { status: 408, json: { success: false, error: 'timeout' } } : page(url, '# Sin resultados')));
    const res = await request(a).post('/api/products/search').send({ query: 'televisor', scope: 'extended' });
    expect(res.status).toBe(200);
    expect(res.body.products.length).toBeGreaterThan(0);
    expect(res.body.incomplete).toBe(true);
    expect(res.body.sources.find((s: { merchantName: string }) => s.merchantName === 'Lider')).toMatchObject({ status: 'failed' });
  });

  it('el registro de rendimiento se llena con lo medido y se puede consultar', async () => {
    const { app: a } = app((url) => (url.includes('paris.cl') ? page(url, PARIS_TV_MD) : page(url, '# Sin resultados')));
    await request(a).post('/api/products/search').send({ query: 'televisor' });
    const res = await request(a).get('/api/stores/performance');
    const paris = res.body.stores.find((s: { key: string }) => s.key === 'paris');
    expect(paris).toMatchObject({ samples: 1, ok: 1, errors: 0, timeouts: 0 });
    expect(paris.latencyMs).toBeGreaterThanOrEqual(0);
    expect(res.body.stores.find((s: { key: string }) => s.key === 'falabella')).toMatchObject({ empty: 1 });
  });

  it('el límite de solicitudes de Firecrawl y el corte por el límite total no son fallas de la tienda (no la sacan de la rápida)', async () => {
    const limited = { status: 429, json: { success: false, error: 'Rate limit exceeded' } };
    const { app: a, calls } = app((url) => (url.includes('paris.cl') ? page(url, PARIS_TV_MD) : url.includes('falabella.com') ? never() : url.includes('ripley.cl') ? limited : page(url, '# Sin resultados')), [], { searchDeadlineMs: 400 });
    for (let i = 0; i < 2; i++) await request(a).post('/api/products/search').send({ query: `televisor ${i ? 'led' : ''}`.trim() });
    const perf = (await request(a).get('/api/stores/performance')).body.stores as { key: string; coolingDown: boolean }[];
    // Dos cortes seguidos (Falabella) y dos 429 seguidos (Ripley): ninguno queda anotado como falla de la tienda.
    expect(perf.find((s) => s.key === 'falabella')).toBeUndefined();
    expect(perf.find((s) => s.key === 'ripley')).toBeUndefined();
    const before = calls.length;
    await request(a).post('/api/products/search').send({ query: 'smart tv' });
    const next = scrapedUrls(calls.slice(before));
    expect(next.some((u) => u.includes('falabella.com'))).toBe(true);
    expect(next.some((u) => u.includes('ripley.cl'))).toBe(true);
  });

  it('si TODAS las tiendas responden "límite de solicitudes", se informa eso (no "no pudimos leer las páginas")', async () => {
    const { app: a } = app(() => ({ status: 429, json: { success: false, error: 'Rate limit exceeded' } }));
    const res = await request(a).post('/api/products/search').send({ query: 'televisor' });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('firecrawl_rate_limited');
    expect(res.body.error.message).toMatch(/demasiadas solicitudes/);
  });

  it('si Lider responde rápido en una búsqueda ampliada, entra en la siguiente búsqueda rápida', async () => {
    const { app: a, calls } = app((url) => page(url, '# Sin resultados'));
    await request(a).post('/api/products/search').send({ query: 'lavadora', scope: 'extended' });
    const before = scrapedUrls(calls).length;
    await request(a).post('/api/products/search').send({ query: 'refrigerador' });
    expect(scrapedUrls(calls).slice(before)).toContain(urlOf('lider', 'refrigerador'));
  });

  it('supermercado: solo Lider vende la categoría, así que la búsqueda rápida la incluye igual', async () => {
    const { calls, app: a } = app((url) => page(url, '# Sin resultados'));
    await request(a).post('/api/products/search').send({ query: 'arroz grado 1' });
    expect(scrapedUrls(calls)).toContain(urlOf('lider', 'arroz grado 1'));
  });

  it('mascotas (ampliada): Lider directo + búsqueda web como complemento, sin repetir la cadena directa', async () => {
    const web = [
      { url: 'https://www.lider.cl/browse/mascotas/123', title: 'Mascotas | Lider', description: '' },
      { url: 'https://www.superzoo.cl/perro/alimento/', title: 'Alimento para perro | Superzoo', description: '' },
    ];
    const { app: a, calls } = app((url) => page(url, '# Sin resultados'), web);
    await request(a).post('/api/products/search').send({ query: 'alimento para perro', scope: 'extended' });
    expect(calls.some((c) => c.path === '/v2/search')).toBe(true);
    const scraped = scrapedUrls(calls);
    expect(scraped).toContain(urlOf('lider', 'alimento para perro'));
    expect(scraped).not.toContain('https://www.lider.cl/browse/mascotas/123');
    expect(scraped).toContain('https://www.superzoo.cl/perro/alimento/');
  });
});

describe('Cancelación', () => {
  it('si la persona cancela, se cortan las extracciones en curso y no se sigue gastando', async () => {
    const aborted: string[] = [];
    const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      return new Promise<Response>((_, reject) =>
        init?.signal?.addEventListener('abort', () => {
          aborted.push(body.url);
          reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
        }),
      );
    }) as typeof fetch;
    const provider = new FirecrawlProvider(new FirecrawlClient({ apiKey: SECRET, timeoutMs: 5_000, maxRetries: 0, fetchImpl }), { searchLimit: 10, scrapeLimit: 5, scrapeConcurrency: 2, useProductFormat: false, retail: { limit: 8, concurrency: 4, timeoutMs: 35_000 } });
    const ctrl = new AbortController();
    const started: string[] = [];
    const p = provider.search({ query: 'televisor' }, { signal: ctrl.signal, emit: { status: () => {}, product: () => {}, planned: (pages) => started.push(...pages.map((x) => x.url)) } });
    await new Promise((r) => setTimeout(r, 50));
    ctrl.abort();
    await expect(p).rejects.toMatchObject({ code: 'aborted' });
    // Las 4 que estaban en curso se cancelaron y las 2 restantes nunca empezaron.
    expect(aborted).toHaveLength(4);
    expect(started).toHaveLength(6);
  });
});

describe('Registro de rendimiento (temporal)', () => {
  it('un error aislado no saca a una tienda; dos seguidos la dejan fuera de la rápida por un rato, y luego vuelve', () => {
    let now = 0;
    const st = new StoreStats({ now: () => now, cooldownMs: 600_000, ttlMs: 3_600_000 });
    const u = 'https://www.paris.cl/search/?q=tv';
    st.recordPage(u, { ms: 9_000, result: 'error', products: 0 });
    expect(st.coolingDown(u)).toBe(false);
    st.recordPage(u, { ms: 35_000, result: 'timeout', products: 0 });
    expect(st.coolingDown(u)).toBe(true);
    now += 600_001;
    expect(st.coolingDown(u)).toBe(false);
    st.recordPage(u, { ms: 8_000, result: 'ok', products: 6 });
    expect(st.get('paris')).toMatchObject({ consecutiveFailures: 0, ok: 1, errors: 1, timeouts: 1 });
  });

  it('los datos caducan: una tienda lenta vuelve a su tiempo de referencia', () => {
    let now = 0;
    const st = new StoreStats({ now: () => now, ttlMs: 3_600_000 });
    const u = 'https://www.lider.cl/search?q=tv';
    st.recordPage(u, { ms: 65_000, result: 'timeout', products: 0 });
    expect(st.expectedMs(u, 42_000, 15_000)).toBe(65_000);
    now += 3_600_001;
    expect(st.expectedMs(u, 42_000, 15_000)).toBe(42_000);
  });

  it('registra si la tienda publica datos legibles en sus fichas', () => {
    const st = new StoreStats();
    st.recordVerification('https://simple.ripley.cl/tv-123p', false);
    st.recordVerification('https://simple.ripley.cl/tv-456p', true);
    expect(st.snapshot().find((x) => x.key === 'ripley')).toMatchObject({ verifyTotal: 2, verifyOk: 1, verifyRate: 0.5 });
  });
});

describe('Relevancia con sinónimos de las tiendas', () => {
  it('"televisor" reconoce "SMART TV" y "Led 55\\" … Smart TV"; no un soporte', () => {
    expect(listingRelevance('SMART TV SAMSUNG LED 4K UHD 55” U8000H', 'televisor')).toBe(1);
    expect(listingRelevance('Led 55" LG 55NU800BPSB / Ultra HD 4K / Smart TV', 'televisores')).toBe(1);
    expect(listingRelevance('Soporte de pared articulado', 'televisor')).toBe(0);
    expect(listingRelevance('Smartphone Samsung Galaxy A17', 'celular')).toBe(1);
  });
});

describe('Accesorios (caso real Easy, 2026-12-03)', () => {
  it('"televisor" no acepta un rack, un soporte ni un dispositivo de streaming; sí si la persona los pide', () => {
    expect(listingRelevance("Rack TV Benitto M 50'' natural/blanco 120x30x40 cm", 'televisor')).toBe(0);
    expect(listingRelevance('STREAMING TV ROKU 4K STREM ROKU', 'televisor')).toBe(0);
    expect(listingRelevance('Funda silicona para celular Galaxy A17', 'celular')).toBe(0);
    expect(listingRelevance('Soporte TV pared 32-55"', 'soporte tv')).toBe(1);
    expect(listingRelevance('Smart TV LG 32" HD WebOS AI 32LB650BPSA 2026', 'televisor')).toBe(1);
    // Caso real Paris: el control viene incluido, después del producto.
    expect(listingRelevance("Mini LED Smart TV 55'' 4K UHD Vision AI M75H 2026 + Control", 'televisor')).toBe(1);
    expect(listingRelevance('Lavadora Automática 9.5 Kg con base', 'lavadora')).toBe(1);
    // Segunda ronda real (Easy): mueble, luces y proyector que mencionan "TV".
    expect(listingRelevance('Panel TV 55" Atlanta café', 'televisor')).toBe(0);
    expect(listingRelevance('Envisual TV Retroiluminación T2', 'televisor')).toBe(0);
    expect(listingRelevance('XGIMI Vibe One Proyector 1080p con Google TV', 'televisor')).toBe(0);
    expect(listingRelevance('Proyector portátil Full HD', 'proyector')).toBe(1);
    expect(listingRelevance('TV Stick Roku Streaming Stick 3840MX', 'televisor')).toBe(0);
    expect(listingRelevance('Televisor 50” UHD Smart TV Roku C50v1ur Caixun', 'televisor')).toBe(1);
    // "lavadora" en Sodimac (real): llave, limpiador y servicio de instalación.
    expect(listingRelevance('Llave al Muro Lavadora Mossini Plateado', 'lavadora')).toBe(0);
    expect(listingRelevance('Limpia lavadoras 100 gr.', 'lavadora')).toBe(0);
    expect(listingRelevance('Instalación de Lavadoras o Secadoras', 'lavadora')).toBe(0);
    expect(listingRelevance('Lavadora Carga Superior 16 kg LG WT16WVG6', 'lavadora')).toBe(1);
  });
});
