import { loadConfig, type AppConfig } from '../src/config';

export function testConfig(over: Partial<AppConfig> = {}): AppConfig {
  return {
    ...loadConfig({ FRONTEND_URL: 'http://localhost:5173' } as NodeJS.ProcessEnv),
    firecrawlApiKey: null,
    demoMode: true,
    firecrawlMaxRetries: 0,
    firecrawlTimeoutMs: 2000,
    // Las pruebas existentes cubren la búsqueda web; la búsqueda directa en cadenas tiene sus propias pruebas.
    retailSearch: false,
    ...over,
  };
}

export const SECRET = 'fc-test-secret-key-1234567890';

type MockReply = { status: number; json: unknown };
type Handler = (path: string, body: any) => MockReply | Promise<MockReply>;

export function mockFetch(handler: Handler) {
  const calls: { path: string; body: any; auth: string | null }[] = [];
  const fn = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    const auth = new Headers(init?.headers).get('authorization');
    calls.push({ path: url.pathname, body, auth });
    const signal = init?.signal;
    if (signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
    // Como fetch real: si se cancela mientras espera la respuesta, rechaza.
    const r = await Promise.race([
      handler(url.pathname, body),
      new Promise<never>((_, reject) => signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })), { once: true })),
    ]);
    return new Response(JSON.stringify(r.json), { status: r.status, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { fn, calls };
}

export const WEB_RESULTS = [
  { url: 'https://www.falabella.com/falabella-cl/product/1111111/lavadora-8-kg', title: 'Lavadora 8 kg Carga Superior', description: 'Lavadora $259.990' },
  { url: 'https://simple.ripley.cl/lavadora-9kg-inverter-2000123456789p', title: 'Lavadora 9 kg Inverter', description: '' },
  { url: 'https://www.paris.cl/lavadora-7kg-123456789.html', title: 'Lavadora 7 kg', description: '' },
  { url: 'https://www.falabella.com/falabella-cl/search?Ntt=lavadora', title: 'Lavadoras | Falabella', description: 'Resultados' },
  { url: 'https://es.wikipedia.org/wiki/Lavadora', title: 'Lavadora - Wikipedia', description: '' },
  { url: 'http://192.168.0.1/product/1', title: 'Router lavadora', description: '' },
  { url: 'https://www.falabella.com/falabella-cl/product/1111111/lavadora-8-kg?utm_source=x', title: 'Lavadora 8 kg Carga Superior', description: '' },
];

export function scrapeFor(url: string): MockReply {
  if (url.includes('falabella')) {
    return {
      status: 200,
      json: {
        success: true,
        data: {
          markdown:
            '# Lavadora 8 kg Carga Superior\n\nPrecio internet\n$ 259.990\n\nPrecio normal $299.990\n\nTarjeta CMR $249.990\n\nVendido por Falabella\n\nDespacho a domicilio\n\n## Especificaciones\n- Capacidad: 8 kg\n- Panel con perilla y botones físicos\n',
          product: { title: 'Lavadora 8 kg Carga Superior', brand: 'Hogarmax', variants: [{ price: { amount: 259990, currency: 'CLP' }, availability: { inStock: true } }] },
          metadata: { title: 'Lavadora', sourceURL: url, url, statusCode: 200, ogImage: 'https://images.example.cl/lav.jpg' },
        },
      },
    };
  }
  if (url.includes('ripley')) {
    // sin precio y sin despacho informado
    return {
      status: 200,
      json: { success: true, data: { markdown: '# Lavadora 9 kg Inverter\n\nVendido por ElectroTercero SpA\n', metadata: { title: 'Lavadora 9 kg Inverter | Ripley', sourceURL: url, url, statusCode: 200 } } },
    };
  }
  return { status: 500, json: { success: false, code: 'UNKNOWN_ERROR', error: 'An unexpected error occurred on the server.' } };
}
