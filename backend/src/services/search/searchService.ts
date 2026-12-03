import { dedupeProducts, ProductResultSchema, type SearchRequest, type SearchResponse } from '@pausa/shared';
import { MemoryCache } from '../cache/memoryCache';
import { cacheKeyFor } from './queryBuilder';
import { noopEmitter, SearchError, type ProductSearchProvider, type SearchEmitter } from './providers';

export interface SearchServiceOptions {
  firecrawl: ProductSearchProvider | null;
  demo: ProductSearchProvider;
  demoMode: boolean;
  cacheTtlSeconds: number;
}

export class SearchService {
  private readonly cache: MemoryCache<SearchResponse>;

  constructor(private readonly opts: SearchServiceOptions) {
    this.cache = new MemoryCache<SearchResponse>(opts.cacheTtlSeconds * 1000);
  }

  modeFor(req: SearchRequest): 'firecrawl' | 'demo' {
    if (req.demo || this.opts.demoMode || !this.opts.firecrawl) return 'demo';
    return 'firecrawl';
  }

  async search(req: SearchRequest, ctx: { signal?: AbortSignal; emit?: SearchEmitter } = {}): Promise<SearchResponse> {
    const emit = ctx.emit ?? noopEmitter;
    const mode = this.modeFor(req);
    const key = cacheKeyFor(req, mode);

    const hit = this.cache.get(key);
    if (hit) {
      emit.status('found', 'Ya encontré algunas opciones');
      for (const p of hit.products) emit.product(p);
      return { ...hit, query: req.query, cached: true, timings: null };
    }

    const provider = mode === 'demo' ? this.opts.demo : this.opts.firecrawl!;
    const result = await provider.search(req, { signal: ctx.signal, emit });
    if (ctx.signal?.aborted) throw new SearchError('aborted', 'La búsqueda fue cancelada.', 499, false);

    // Validación final (defensa en profundidad) y eliminación de duplicados.
    const products = dedupeProducts(result.products.filter((p) => ProductResultSchema.safeParse(p).success));
    const response: SearchResponse = {
      mode,
      query: req.query,
      builtQuery: result.builtQuery,
      products,
      sources: result.sources,
      warnings: result.warnings,
      fetchedAt: new Date().toISOString(),
      incomplete: result.incomplete,
      cached: false,
      timings: result.timings ?? null,
      ...(mode === 'firecrawl' ? { scope: req.scope ?? 'quick' } : {}),
    };
    // No se guardan en caché búsquedas incompletas: la próxima podría completarse.
    if (!result.incomplete) this.cache.set(key, response);
    return response;
  }
}
