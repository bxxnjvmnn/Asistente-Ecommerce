import { RETAIL_SEARCH_SITES, retailSearchUrl, retailSitesFor } from '@pausa/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { listingRelevance } from '../src/services/normalization/listingParser';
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

function app(scrape: (url: string) => { status: number; json: unknown } | Promise<{ status: number; json: unknown }>, web: unknown[] = []) {
  const m = mockFetch((path, body) => (path === '/v2/search' ? { status: 200, json: { success: true, data: { web } } } : scrape(body.url)));
  const a = createApp(testConfig({ firecrawlApiKey: SECRET, demoMode: false, retailSearch: true }), { fetchImpl: m.fn });
  return { app: a, calls: m.calls };
}

describe('Búsqueda directa en grandes cadenas', () => {
  it('"televisor": abre el buscador de cada cadena de electrodomésticos (8), sin búsqueda web, y reconoce "Smart TV"', async () => {
    const { app: a, calls } = app((url) => (url.includes('paris.cl') ? page(url, PARIS_TV_MD) : page(url, '# Sin resultados')));
    const res = await request(a).post('/api/products/search').send({ query: 'televisor' });
    expect(res.status).toBe(200);
    expect(calls.some((c) => c.path === '/v2/search')).toBe(false);
    const scraped = calls.filter((c) => c.path === '/v2/scrape').map((c) => c.body.url);
    const expected = retailSitesFor('electrodomesticos').sites.map((s) => retailSearchUrl(s, 'televisor'));
    expect(new Set(scraped)).toEqual(new Set(expected));
    expect(scraped).toHaveLength(8);
    expect(scraped).toContain('https://www.falabella.com/falabella-cl/search?Ntt=televisor');
    // Páginas de resultados: sin el formato `product` y con el tiempo propio de las tiendas lentas.
    const body = calls.find((c) => c.body?.url?.includes('lider.cl'))!.body;
    expect(body.formats).toEqual(['markdown']);
    expect(body.timeout).toBe(60_000);
    const titles = res.body.products.map((p: { title: string }) => p.title);
    expect(titles).toEqual(expect.arrayContaining([expect.stringMatching(/Smart TV 50/), expect.stringMatching(/QLED Smart TV 40/)]));
    expect(titles).not.toContain('Soporte de pared articulado');
    expect(res.body.products.find((p: { title: string }) => /U8000H/.test(p.title))).toMatchObject({ price: 289990, merchant: { name: 'Paris' } });
  });

  it('una tienda lenta o con error no detiene a las demás y la búsqueda se marca incompleta', async () => {
    const { app: a } = app((url) => (url.includes('paris.cl') ? page(url, PARIS_TV_MD) : url.includes('lider.cl') ? { status: 408, json: { success: false, error: 'timeout' } } : page(url, '# Sin resultados')));
    const res = await request(a).post('/api/products/search').send({ query: 'televisor' });
    expect(res.status).toBe(200);
    expect(res.body.products.length).toBeGreaterThan(0);
    expect(res.body.incomplete).toBe(true);
    expect(res.body.sources.find((s: { merchantName: string }) => s.merchantName === 'Lider')).toMatchObject({ status: 'failed' });
  });

  it('supermercado/mascotas: Lider directo + búsqueda web como complemento, sin repetir la cadena directa', async () => {
    const web = [
      { url: 'https://www.lider.cl/browse/mascotas/123', title: 'Mascotas | Lider', description: '' },
      { url: 'https://www.superzoo.cl/perro/alimento/', title: 'Alimento para perro | Superzoo', description: '' },
    ];
    const { app: a, calls } = app((url) => page(url, '# Sin resultados'), web);
    await request(a).post('/api/products/search').send({ query: 'alimento para perro' });
    expect(calls.some((c) => c.path === '/v2/search')).toBe(true);
    const scraped = calls.filter((c) => c.path === '/v2/scrape').map((c) => c.body.url as string);
    expect(scraped).toContain(retailSearchUrl(RETAIL_SEARCH_SITES.find((s) => s.merchantId === 'lider')!, 'alimento para perro'));
    expect(scraped).not.toContain('https://www.lider.cl/browse/mascotas/123');
    expect(scraped).toContain('https://www.superzoo.cl/perro/alimento/');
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
