import { dedupeProducts, type ProductResult, type SearchRequest, type SearchSource, type SearchWarning } from '@pausa/shared';
import { mapLimit } from '../cache/memoryCache';
import { normalizeScrapedProduct } from '../normalization/normalizeProduct';
import { buildSearchQuery } from '../search/queryBuilder';
import { selectForScrape } from '../search/resultFilter';
import { SearchError, type ProductSearchProvider, type ProviderContext, type ProviderResult } from '../search/providers';
import { FirecrawlError, type FirecrawlClient } from './client';

export interface FirecrawlProviderOptions {
  searchLimit: number;
  scrapeLimit: number;
  scrapeConcurrency: number;
  useProductFormat: boolean;
}

const ERROR_MESSAGES: Record<string, { status: number; message: string }> = {
  not_configured: { status: 503, message: 'La búsqueda real no está configurada (falta la API Key de Firecrawl).' },
  auth: { status: 502, message: 'El servicio de búsqueda rechazó la credencial configurada.' },
  quota: { status: 503, message: 'Se agotaron los créditos del servicio de búsqueda.' },
  rate_limited: { status: 503, message: 'El servicio de búsqueda está recibiendo demasiadas solicitudes. Intenta en un momento.' },
  timeout: { status: 504, message: 'El servicio de búsqueda tardó demasiado en responder.' },
  aborted: { status: 499, message: 'La búsqueda fue cancelada.' },
};

/**
 * Flujo: consulta → Firecrawl Search → filtrar/priorizar fichas → Firecrawl Scrape (limitado,
 * con concurrencia acotada) → normalizar y validar → eliminar duplicados.
 */
export class FirecrawlProvider implements ProductSearchProvider {
  readonly mode = 'firecrawl' as const;

  constructor(
    private readonly client: FirecrawlClient,
    private readonly opts: FirecrawlProviderOptions,
  ) {}

  async search(req: SearchRequest, ctx: ProviderContext): Promise<ProviderResult> {
    const { term, query } = buildSearchQuery(req);
    const warnings: SearchWarning[] = [];
    const sources: SearchSource[] = [];

    ctx.emit.status('searching', 'Estoy buscando productos en diferentes tiendas');
    let web;
    try {
      web = await this.client.search({ query, limit: this.opts.searchLimit }, ctx.signal);
    } catch (err) {
      if (err instanceof FirecrawlError) {
        const e = ERROR_MESSAGES[err.code] ?? { status: 502, message: 'No pudimos completar la búsqueda real.' };
        throw new SearchError(`firecrawl_${err.code}`, e.message, e.status, true);
      }
      throw err;
    }

    const { selected, skipped } = selectForScrape(web, term, this.opts.scrapeLimit);
    for (const s of skipped.slice(0, 10)) sources.push({ url: s.url, merchantName: s.merchantName, status: 'skipped', reason: s.score < 2 ? 'No parece una ficha de producto' : 'Límite de fichas por búsqueda' });
    if (selected.length === 0) {
      warnings.push({ code: 'no_product_pages', message: 'No encontramos fichas de producto claras para esta búsqueda. Prueba con otras palabras.' });
      return { products: [], sources, warnings, incomplete: false, builtQuery: query };
    }

    ctx.emit.status('reviewing', 'Estoy revisando las alternativas disponibles');
    const fetchedAt = new Date().toISOString();
    const products: ProductResult[] = [];
    let failures = 0;
    let announced = false;

    const results = await mapLimit(
      selected,
      this.opts.scrapeConcurrency,
      async (c) => {
        const data = await this.client.scrape(c.url, { productFormat: this.opts.useProductFormat }, ctx.signal);
        const p = normalizeScrapedProduct(data, c, fetchedAt);
        if (p) {
          // carga progresiva: se envía apenas se valida
          if (!dedupeProducts([...products, p]).includes(p)) return null;
          products.push(p);
          ctx.emit.product(p);
          if (!announced) {
            announced = true;
            ctx.emit.status('found', 'Ya encontré algunas opciones');
          }
        }
        return p;
      },
      ctx.signal,
    );

    results.forEach((r, i) => {
      const c = selected[i];
      if (r.status === 'fulfilled' && r.value) sources.push({ url: c.url, merchantName: c.merchantName, status: 'ok', reason: null });
      else if (r.status === 'fulfilled') sources.push({ url: c.url, merchantName: c.merchantName, status: 'failed', reason: 'No se pudieron leer datos de producto válidos' });
      else {
        failures++;
        const code = r.reason instanceof FirecrawlError ? r.reason.code : 'error';
        sources.push({ url: c.url, merchantName: c.merchantName, status: 'failed', reason: code === 'timeout' ? 'Tiempo de espera agotado' : 'No se pudo extraer la página' });
        if (code === 'quota') warnings.push({ code: 'firecrawl_quota', message: 'Se agotaron los créditos durante la búsqueda.' });
      }
    });

    // Incompleta = alguna tienda falló (no cuenta páginas que simplemente no eran fichas).
    const incomplete = failures > 0;
    if (incomplete) warnings.push({ code: 'incomplete', message: 'Algunas tiendas no pudieron revisarse. La búsqueda puede estar incompleta.' });
    if (ctx.signal?.aborted) throw new SearchError('aborted', ERROR_MESSAGES.aborted.message, 499, false);
    if (products.length === 0 && failures === selected.length) {
      throw new SearchError('firecrawl_scrape_failed', 'No pudimos leer las páginas de las tiendas en este momento.', 502, true);
    }
    return { products: dedupeProducts(products), sources, warnings, incomplete, builtQuery: query };
  }
}
