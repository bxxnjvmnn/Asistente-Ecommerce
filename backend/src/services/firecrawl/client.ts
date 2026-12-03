import { z } from 'zod';

/**
 * Cliente REST mínimo para Firecrawl v2 (https://docs.firecrawl.dev/).
 *  - POST /v2/search  → data.web[] { url, title, description, ... }
 *  - POST /v2/scrape  → data { markdown, product?, metadata }
 *
 * Las respuestas se validan con esquemas permisivos: Firecrawl puede agregar campos,
 * y lo que viene de los sitios se trata siempre como dato no confiable.
 */

export type FirecrawlErrorCode =
  | 'not_configured'
  | 'auth'
  | 'quota'
  | 'rate_limited'
  | 'timeout'
  | 'bad_request'
  | 'upstream'
  | 'aborted'
  | 'invalid_response';

export class FirecrawlError extends Error {
  constructor(
    public readonly code: FirecrawlErrorCode,
    message: string,
    public readonly status: number | null = null,
  ) {
    super(message);
    this.name = 'FirecrawlError';
  }
  get retryable(): boolean {
    return this.code === 'rate_limited' || this.code === 'timeout' || this.code === 'upstream';
  }
}

const WebResultSchema = z
  .object({
    url: z.string(),
    title: z.string().nullish(),
    description: z.string().nullish(),
    position: z.number().nullish(),
  })
  .passthrough();
export type FirecrawlWebResult = z.infer<typeof WebResultSchema>;

const SearchResponseSchema = z
  .object({
    success: z.boolean().optional(),
    // La referencia v2 usa data.web; algunos ejemplos muestran data como arreglo.
    data: z.union([z.object({ web: z.array(WebResultSchema).optional() }).passthrough(), z.array(WebResultSchema)]),
    warning: z.string().nullish(),
    creditsUsed: z.number().nullish(),
  })
  .passthrough();

const MoneySchema = z.object({ amount: z.number().nullish(), currency: z.string().nullish(), formatted: z.string().nullish() }).passthrough();

export const FirecrawlProductSchema = z
  .object({
    title: z.string().nullish(),
    brand: z.string().nullish(),
    category: z.string().nullish(),
    url: z.string().nullish(),
    description: z.string().nullish(),
    sku: z.string().nullish(),
    mpn: z.string().nullish(),
    model: z.string().nullish(),
    images: z.array(z.union([z.string(), z.object({ url: z.string().nullish() }).passthrough()])).nullish(),
    image: z.string().nullish(),
    variants: z
      .array(
        z
          .object({
            title: z.string().nullish(),
            price: z.union([MoneySchema, z.number()]).nullish(),
            compareAtPrice: z.union([MoneySchema, z.number()]).nullish(),
            originalPrice: z.union([MoneySchema, z.number()]).nullish(),
            availability: z.object({ inStock: z.boolean().nullish(), text: z.string().nullish() }).passthrough().nullish(),
          })
          .passthrough(),
      )
      .nullish(),
  })
  .passthrough();
export type FirecrawlProduct = z.infer<typeof FirecrawlProductSchema>;

const ScrapeDataSchema = z
  .object({
    markdown: z.string().nullish(),
    rawHtml: z.string().nullish(),
    product: z.unknown().nullish(),
    metadata: z
      .object({
        title: z.union([z.string(), z.array(z.string())]).nullish(),
        description: z.union([z.string(), z.array(z.string())]).nullish(),
        ogImage: z.union([z.string(), z.array(z.string())]).nullish(),
        'og:image': z.union([z.string(), z.array(z.string())]).nullish(),
        sourceURL: z.string().nullish(),
        url: z.string().nullish(),
        statusCode: z.number().nullish(),
        error: z.string().nullish(),
      })
      .passthrough()
      .nullish(),
  })
  .passthrough();
export type FirecrawlScrapeData = z.infer<typeof ScrapeDataSchema>;

const ScrapeResponseSchema = z.object({ success: z.boolean().optional(), data: ScrapeDataSchema }).passthrough();

export interface FirecrawlClientOptions {
  apiKey: string | null;
  baseUrl?: string;
  timeoutMs: number;
  maxRetries: number;
  fetchImpl?: typeof fetch;
}

function classify(status: number, body: unknown): FirecrawlError {
  const msg =
    (body && typeof body === 'object' && 'error' in body && typeof (body as { error: unknown }).error === 'string'
      ? (body as { error: string }).error
      : null) ?? `HTTP ${status}`;
  if (status === 401 || status === 403) return new FirecrawlError('auth', `Firecrawl rechazó la API Key (${msg})`, status);
  if (status === 402) return new FirecrawlError('quota', `Firecrawl: créditos insuficientes (${msg})`, status);
  if (status === 429) return new FirecrawlError('rate_limited', `Firecrawl: límite de solicitudes (${msg})`, status);
  if (status === 408) return new FirecrawlError('timeout', `Firecrawl: tiempo de espera agotado (${msg})`, status);
  if (status === 400 || status === 422) return new FirecrawlError('bad_request', `Firecrawl: solicitud inválida (${msg})`, status);
  return new FirecrawlError('upstream', `Firecrawl: error del servicio (${msg})`, status);
}

export class FirecrawlClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly opts: FirecrawlClientOptions) {
    this.baseUrl = (opts.baseUrl ?? 'https://api.firecrawl.dev').replace(/\/$/, '');
    this.fetchImpl = opts.fetchImpl ?? fetch;
  }

  get configured(): boolean {
    return Boolean(this.opts.apiKey);
  }

  /**
   * @param retryOnTimeout si es false, un tiempo agotado no se reintenta (una página lenta no debe
   *   duplicar la espera de toda la búsqueda; las demás tiendas siguen).
   */
  private async post(path: string, body: unknown, signal?: AbortSignal, retryOnTimeout = true, timeoutMs = this.opts.timeoutMs): Promise<unknown> {
    if (!this.opts.apiKey) throw new FirecrawlError('not_configured', 'FIRECRAWL_API_KEY no está configurada');
    let attempt = 0;
    for (;;) {
      if (signal?.aborted) throw new FirecrawlError('aborted', 'Búsqueda cancelada');
      // Margen para que Firecrawl alcance a responder su propio 408 antes de cortar la conexión.
      const timeout = AbortSignal.timeout(timeoutMs + Math.min(5000, Math.round(timeoutMs * 0.2)));
      const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
      try {
        const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${this.opts.apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: combined,
        });
        const json: unknown = await res.json().catch(() => null);
        if (!res.ok) throw classify(res.status, json);
        return json;
      } catch (err) {
        let fe: FirecrawlError;
        if (err instanceof FirecrawlError) fe = err;
        else if (signal?.aborted) fe = new FirecrawlError('aborted', 'Búsqueda cancelada');
        else if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError'))
          fe = new FirecrawlError('timeout', 'Firecrawl no respondió a tiempo');
        else fe = new FirecrawlError('upstream', `No se pudo contactar a Firecrawl: ${(err as Error)?.message ?? 'error'}`);
        if (fe.retryable && (retryOnTimeout || fe.code !== 'timeout') && attempt < this.opts.maxRetries) {
          attempt++;
          await new Promise((r) => setTimeout(r, 600 * attempt));
          continue;
        }
        throw fe;
      }
    }
  }

  async search(params: { query: string; limit: number; country?: string; location?: string }, signal?: AbortSignal): Promise<FirecrawlWebResult[]> {
    const json = await this.post(
      '/v2/search',
      {
        query: params.query.slice(0, 500),
        limit: params.limit,
        sources: [{ type: 'web' }],
        country: params.country ?? 'CL',
        location: params.location ?? 'Chile',
        timeout: this.opts.timeoutMs,
      },
      signal,
    );
    const parsed = SearchResponseSchema.safeParse(json);
    if (!parsed.success) throw new FirecrawlError('invalid_response', 'Respuesta de búsqueda con formato inesperado');
    const data = parsed.data.data;
    return Array.isArray(data) ? data : (data.web ?? []);
  }

  /**
   * `rawHtml` se pide solo para confirmar precios: el servidor lee los datos estructurados (JSON-LD)
   * de la ficha y descarta el HTML (nunca se reenvía al navegador).
   */
  async scrape(url: string, opts: { productFormat: boolean; rawHtml?: boolean; maxAgeMs?: number; /** Tiempo propio (p. ej. tiendas lentas). */ timeoutMs?: number }, signal?: AbortSignal): Promise<FirecrawlScrapeData> {
    const timeoutMs = opts.timeoutMs ?? this.opts.timeoutMs;
    const body = (formats: string[]) => ({
      url,
      formats,
      // Firecrawl entrega por defecto copias de hasta 2 días; los precios cambian antes.
      ...(opts.maxAgeMs !== undefined ? { maxAge: opts.maxAgeMs } : {}),
      onlyMainContent: true,
      timeout: timeoutMs,
      location: { country: 'CL', languages: ['es-CL'] },
      blockAds: true,
      // Nunca enviamos cookies ni cabeceras de sesión del usuario.
    });
    let json: unknown;
    try {
      const base = opts.rawHtml ? ['markdown', 'rawHtml'] : ['markdown'];
      json = await this.post('/v2/scrape', body(opts.productFormat ? [...base, 'product'] : base), signal, false, timeoutMs);
    } catch (err) {
      // Si la cuenta o la versión de la API no acepta el formato "product", reintentamos solo con markdown.
      if (opts.productFormat && err instanceof FirecrawlError && err.code === 'bad_request') {
        json = await this.post('/v2/scrape', body(opts.rawHtml ? ['markdown', 'rawHtml'] : ['markdown']), signal, false, timeoutMs);
      } else throw err;
    }
    const parsed = ScrapeResponseSchema.safeParse(json);
    if (!parsed.success) throw new FirecrawlError('invalid_response', 'Respuesta de extracción con formato inesperado');
    return parsed.data.data;
  }
}
