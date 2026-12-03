import type { ProductResult, SearchMode, SearchRequest, SearchSource, SearchWarning } from '@pausa/shared';

/**
 * Arquitectura híbrida: cada fuente de productos implementa esta interfaz.
 * Hoy: FirecrawlProvider (búsqueda real) y DemoProvider (catálogo ficticio).
 * Futuro: AuthorizedFeedProvider (catálogos/APIs autorizadas por comercios) y
 * DatabaseProvider (base centralizada con historial de precios y actualizaciones periódicas).
 */
export interface SearchEmitter {
  status(stage: 'searching' | 'reviewing' | 'found', message: string): void;
  product(p: ProductResult): void;
  /** Páginas de tiendas que se van a revisar (estado real, no un porcentaje estimado). */
  planned?(pages: { url: string; merchantName: string }[]): void;
  /** Una página terminó de revisarse (bien, con error u omitida). */
  source?(source: SearchSource, productCount: number): void;
}

export interface ProviderContext {
  signal?: AbortSignal;
  emit: SearchEmitter;
}

export interface ProviderResult {
  products: ProductResult[];
  sources: SearchSource[];
  warnings: SearchWarning[];
  incomplete: boolean;
  builtQuery: string | null;
  timings?: { searchMs: number | null; firstProductMs: number | null; totalMs: number } | null;
}

export interface ProductSearchProvider {
  readonly mode: SearchMode;
  search(req: SearchRequest, ctx: ProviderContext): Promise<ProviderResult>;
}

export class SearchError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly httpStatus: number,
    public readonly demoAvailable: boolean,
    /** Detalle técnico para registros del servidor (nunca se envía al navegador). */
    public readonly detail: string | null = null,
  ) {
    super(message);
  }
}

export const noopEmitter: SearchEmitter = { status() {}, product() {}, planned() {}, source() {} };
