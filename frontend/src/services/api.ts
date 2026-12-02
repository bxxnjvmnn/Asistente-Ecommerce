import type {
  ApiError,
  GuideSummary,
  HealthResponse,
  PriceCheckResponse,
  ProductResult,
  RetailGuide,
  RiskAnalysis,
  SearchRequest,
  SearchResponse,
  SearchStreamEvent,
} from '@pausa/shared';
import { analyzeRisk } from '@pausa/shared';

/** Cliente del backend de PAUSA. El frontend nunca conoce la API Key de Firecrawl. */
const BASE = '/api';

export class ApiRequestError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly demoAvailable = false,
    public readonly status = 0,
  ) {
    super(message);
  }
}

async function json<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const err = (body as ApiError | null)?.error;
    throw new ApiRequestError(err?.code ?? 'http_error', err?.message ?? 'No pudimos conectar con PAUSA.', err?.demoAvailable ?? false, res.status);
  }
  return body as T;
}

function networkError(err: unknown): never {
  if (err instanceof ApiRequestError) throw err;
  if (err instanceof DOMException && err.name === 'AbortError') throw err;
  throw new ApiRequestError('network', 'No pudimos conectar con el servidor de PAUSA. Revisa que esté encendido.', true);
}

export async function getHealth(): Promise<HealthResponse> {
  return json(await fetch(`${BASE}/health`));
}

/**
 * Búsqueda progresiva: el servidor envía eventos NDJSON a medida que valida cada producto.
 * `signal` permite cancelar búsquedas obsoletas (también libera créditos en el servidor).
 */
export async function searchProducts(req: SearchRequest, onEvent: (e: SearchStreamEvent) => void, signal?: AbortSignal): Promise<SearchResponse> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/products/search/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
      signal,
    });
  } catch (err) {
    networkError(err);
  }
  if (!res.ok || !res.body) return json<SearchResponse>(res);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let final: SearchResponse | null = null;
  for (;;) {
    const { done, value } = await reader.read();
    if (value) buffer += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (!line) continue;
      const event = JSON.parse(line) as SearchStreamEvent;
      if (event.type === 'error') throw new ApiRequestError(event.code, event.message, event.demoAvailable);
      if (event.type === 'done') final = event.response;
      onEvent(event);
    }
    if (done) break;
  }
  if (!final) throw new ApiRequestError('incomplete_stream', 'La búsqueda se interrumpió antes de terminar.', true);
  return final;
}

export async function getGuides(): Promise<GuideSummary[]> {
  return (await json<{ guides: GuideSummary[] }>(await fetch(`${BASE}/guides`))).guides;
}

export async function getGuide(retailerId: string): Promise<{ guide: RetailGuide; specific: boolean }> {
  try {
    return await json(await fetch(`${BASE}/guides/${encodeURIComponent(retailerId)}`));
  } catch (err) {
    networkError(err);
  }
}

/** Usa el backend; si no responde, el mismo motor de reglas corre en el navegador. */
export async function analyzeMessage(input: { text?: string; url?: string }): Promise<RiskAnalysis> {
  try {
    return await json(await fetch(`${BASE}/protect/analyze`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) }));
  } catch (err) {
    if (err instanceof ApiRequestError && err.status === 400) throw err;
    return analyzeRisk(input);
  }
}

export async function getDemoProduct(id: string): Promise<ProductResult> {
  return json(await fetch(`${BASE}/demo/products/${encodeURIComponent(id)}`));
}

/** Confirma el precio en la ficha de la tienda (solo búsqueda real; 1 crédito por ficha nueva). */
export async function verifyPrice(url: string, expectedPrice: number | null, signal?: AbortSignal): Promise<PriceCheckResponse> {
  try {
    return await json(await fetch(`${BASE}/products/verify-price`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url, expectedPrice }), signal }));
  } catch (err) {
    networkError(err);
  }
}
