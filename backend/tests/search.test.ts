import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { mockFetch, scrapeFor, SECRET, testConfig, WEB_RESULTS } from './helpers';

function firecrawlApp(handler?: Parameters<typeof mockFetch>[0]) {
  const m = mockFetch(
    handler ??
      ((path, body) => {
        if (path === '/v2/search') return { status: 200, json: { success: true, data: { web: WEB_RESULTS }, creditsUsed: 2 } };
        return scrapeFor(body.url);
      }),
  );
  const app = createApp(testConfig({ firecrawlApiKey: SECRET, demoMode: false }), { fetchImpl: m.fn });
  return { app, calls: m.calls };
}

describe('GET /api/health', () => {
  it('informa estado sin exponer secretos', async () => {
    const { app } = firecrawlApp();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.firecrawlConfigured).toBe(true);
    expect(JSON.stringify(res.body)).not.toContain(SECRET);
  });
});

describe('Búsqueda con Firecrawl (respuestas controladas)', () => {
  it('API Key válida: busca, filtra, extrae y normaliza', async () => {
    const { app, calls } = firecrawlApp();
    const res = await request(app).post('/api/products/search').send({ query: 'Necesito una lavadora fácil de usar', budgetMax: 300000 });
    expect(res.status).toBe(200);
    expect(res.body.mode).toBe('firecrawl');
    // descarta Wikipedia, IP privada y URL duplicada; la lista de resultados de la tienda sí se lee
    const scraped = calls.filter((c) => c.path === '/v2/scrape').map((c) => c.body.url);
    expect(scraped).toHaveLength(4);
    expect(scraped.some((u: string) => u.includes('wikipedia') || u.includes('192.168'))).toBe(false);
    expect(scraped.filter((u: string) => u.includes('product/1111111'))).toHaveLength(1);
    expect(calls[0].auth).toBe(`Bearer ${SECRET}`);
    expect(calls[0].body.country).toBe('CL');

    const fala = res.body.products.find((p: any) => p.merchant.id === 'falabella');
    expect(fala.price).toBe(259990);
    expect(fala.originalPrice).toBe(299990);
    expect(fala.priceConditions[0].requiresStoreCard).toBe(true);
    expect(fala.seller).toEqual({ name: 'Falabella', type: 'retailer' });
    expect(fala.accessibilityFeatures).toContain('botones físicos');
    expect(fala.sourceType).toBe('firecrawl');
  });

  it('producto sin precio y despacho desconocido quedan en null (no 0)', async () => {
    const { app } = firecrawlApp();
    const res = await request(app).post('/api/products/search').send({ query: 'lavadora' });
    const rip = res.body.products.find((p: any) => p.merchant.id === 'ripley');
    expect(rip.price).toBeNull();
    expect(rip.shippingCost).toBeNull();
    expect(rip.seller.type).toBe('marketplace_seller');
  });

  it('resultados incompletos: devuelve los válidos y lo advierte', async () => {
    const { app } = firecrawlApp();
    const res = await request(app).post('/api/products/search').send({ query: 'lavadora' });
    expect(res.body.incomplete).toBe(true);
    expect(res.body.products).toHaveLength(2);
    expect(res.body.warnings.map((w: any) => w.code)).toContain('incomplete');
  });

  it('API Key inválida (401) → error claro con modo demo disponible', async () => {
    const { app } = firecrawlApp(() => ({ status: 401, json: { success: false, error: 'Unauthorized' } }));
    const res = await request(app).post('/api/products/search').send({ query: 'lavadora' });
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('firecrawl_auth');
    expect(res.body.error.demoAvailable).toBe(true);
    expect(JSON.stringify(res.body)).not.toContain(SECRET);
  });

  it('cuota agotada (402)', async () => {
    const { app } = firecrawlApp(() => ({ status: 402, json: { success: false, code: 'insufficient_credits', error: 'Payment required' } }));
    const res = await request(app).post('/api/products/search').send({ query: 'lavadora' });
    expect(res.body.error.code).toBe('firecrawl_quota');
  });

  it('timeout', async () => {
    const { app } = firecrawlApp(() => ({ status: 408, json: { success: false, error: 'Request timed out' } }));
    const res = await request(app).post('/api/products/search').send({ query: 'lavadora' });
    expect(res.status).toBe(504);
    expect(res.body.error.code).toBe('firecrawl_timeout');
  });

  it('timeout real del cliente (sin respuesta)', async () => {
    const m = mockFetch(() => new Promise(() => {}));
    const slowFetch = ((input: string | URL | Request, init?: RequestInit) =>
      new Promise((_res, rej) => {
        init?.signal?.addEventListener('abort', () => rej(Object.assign(new Error('timeout'), { name: 'TimeoutError' })));
        m.fn(input, init).catch(() => {}); // el mock también rechaza al cancelar
      })) as typeof fetch;
    const app = createApp(testConfig({ firecrawlApiKey: SECRET, demoMode: false, firecrawlTimeoutMs: 1000 }), { fetchImpl: slowFetch });
    const res = await request(app).post('/api/products/search').send({ query: 'lavadora' });
    expect(res.body.error.code).toBe('firecrawl_timeout');
  });

  it('caché: la segunda búsqueda igual no gasta créditos', async () => {
    const handler = (path: string, body: any) => {
      if (path === '/v2/search') return { status: 200, json: { success: true, data: { web: WEB_RESULTS.slice(0, 1) } } };
      return scrapeFor(body.url);
    };
    const { app, calls } = firecrawlApp(handler);
    await request(app).post('/api/products/search').send({ query: 'lavadora' });
    const n = calls.length;
    const res2 = await request(app).post('/api/products/search').send({ query: 'lavadora', budgetMax: 200000 });
    expect(res2.body.cached).toBe(true);
    expect(calls.length).toBe(n);
  });

  it('sin fichas de producto → lista vacía con advertencia', async () => {
    const { app } = firecrawlApp((path) =>
      path === '/v2/search' ? { status: 200, json: { success: true, data: { web: [WEB_RESULTS[4]] } } } : { status: 500, json: {} },
    );
    const res = await request(app).post('/api/products/search').send({ query: 'lavadora' });
    expect(res.body.products).toEqual([]);
    expect(res.body.warnings[0].code).toBe('no_product_pages');
  });

  it('streaming NDJSON entrega estados y productos progresivamente', async () => {
    const { app } = firecrawlApp();
    const res = await request(app).post('/api/products/search/stream').send({ query: 'lavadora' });
    const events = res.text.trim().split('\n').map((l) => JSON.parse(l));
    expect(events[0]).toMatchObject({ type: 'status', stage: 'searching' });
    expect(events.filter((e) => e.type === 'product').length).toBe(2);
    expect(events[events.length - 1].type).toBe('done');
  });
});

describe('Sin API Key / modo demostración', () => {
  it('usa el catálogo demostrativo claramente marcado', async () => {
    const app = createApp(testConfig());
    const res = await request(app).post('/api/products/search').send({ query: 'Necesito una lavadora fácil de usar' });
    expect(res.body.mode).toBe('demo');
    expect(res.body.products.length).toBeGreaterThan(2);
    expect(res.body.products.every((p: any) => p.sourceType === 'demo')).toBe(true);
    expect(res.body.warnings[0].message).toMatch(/ficticios/);
  });

  it('busca en distintas categorías', async () => {
    const app = createApp(testConfig());
    for (const q of ['celular con letras grandes', 'alimento para perro', 'silla de ruedas', 'televisor', 'hervidor']) {
      const res = await request(app).post('/api/products/search').send({ query: q });
      expect(res.body.products.length, q).toBeGreaterThan(0);
    }
  });

  it('búsqueda sin resultados', async () => {
    const app = createApp(testConfig());
    const res = await request(app).post('/api/products/search').send({ query: 'telescopio astronómico' });
    expect(res.body.products).toEqual([]);
  });

  it('el usuario puede pedir modo demo aunque haya API Key', async () => {
    const { app, calls } = firecrawlApp();
    const res = await request(app).post('/api/products/search').send({ query: 'lavadora', demo: true });
    expect(res.body.mode).toBe('demo');
    expect(calls).toHaveLength(0);
  });

  it('valida entradas', async () => {
    const app = createApp(testConfig());
    expect((await request(app).post('/api/products/search').send({ query: 'x' })).status).toBe(400);
    expect((await request(app).post('/api/products/search').send({ query: 'a'.repeat(500) })).status).toBe(400);
    expect((await request(app).post('/api/products/search').set('content-type', 'application/json').send('{malo')).status).toBe(400);
  });
});

describe('Rate limiting', () => {
  it('limita búsquedas reales pero no las de demostración', async () => {
    const m = mockFetch((path, body) => (path === '/v2/search' ? { status: 200, json: { success: true, data: { web: [] } } } : scrapeFor(body.url)));
    const app = createApp(testConfig({ firecrawlApiKey: SECRET, demoMode: false, searchRateLimitPerMinute: 2 }), { fetchImpl: m.fn });
    for (let i = 0; i < 2; i++) expect((await request(app).post('/api/products/search').send({ query: `lavadora ${i}` })).status).toBe(200);
    const limited = await request(app).post('/api/products/search').send({ query: 'lavadora 3' });
    expect(limited.status).toBe(429);
    expect(limited.body.error.message).toMatch(/muchas búsquedas/);
    expect((await request(app).post('/api/products/search').send({ query: 'lavadora', demo: true })).status).toBe(200);
  });
});
