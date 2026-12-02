import { dedupeProducts, type ProductResult, type SearchRequest, type SearchSource, type SearchWarning } from '@pausa/shared';
import { mapLimit } from '../cache/memoryCache';
import { countProductLinks, extractListingItems, listingRelevance, looksLikeLoginWall } from '../normalization/listingParser';
import { normalizeScrapedProduct, productFromListingItem } from '../normalization/normalizeProduct';
import { buildSearchQuery } from '../search/queryBuilder';
import { selectForScrape } from '../search/resultFilter';
import { SearchError, type ProductSearchProvider, type ProviderContext, type ProviderResult } from '../search/providers';
import { FirecrawlError, type FirecrawlClient } from './client';

export interface FirecrawlProviderOptions {
  searchLimit: number;
  scrapeLimit: number;
  scrapeConcurrency: number;
  useProductFormat: boolean;
  /** Máximo de productos que se toman de una misma página de lista. */
  listingItemsPerPage?: number;
}

type PageOutcome = { kind: 'product' | 'listing'; products: ProductResult[] } | { kind: 'login' } | { kind: 'empty' };

const ERROR_MESSAGES: Record<string, { status: number; message: string }> = {
  not_configured: { status: 503, message: 'La búsqueda real no está configurada (falta la API Key de Firecrawl).' },
  auth: { status: 502, message: 'El servicio de búsqueda rechazó la credencial configurada.' },
  quota: { status: 503, message: 'Se agotaron los créditos del servicio de búsqueda.' },
  rate_limited: { status: 503, message: 'El servicio de búsqueda está recibiendo demasiadas solicitudes. Intenta en un momento.' },
  timeout: { status: 504, message: 'El servicio de búsqueda tardó demasiado en responder.' },
  aborted: { status: 499, message: 'La búsqueda fue cancelada.' },
};

/**
 * Flujo: consulta → Firecrawl Search → filtrar/priorizar páginas de tiendas → Firecrawl Scrape (limitado,
 * con concurrencia acotada) → ficha: normalizar · lista: leer cada tarjeta · inicio de sesión: omitir
 * → validar → eliminar duplicados.
 */
/** Tiempo que se recuerda que un sitio pidió iniciar sesión (no se vuelve a gastar una extracción en él). */
const LOGIN_WALL_MEMORY_MS = 60 * 60 * 1000;

export class FirecrawlProvider implements ProductSearchProvider {
  readonly mode = 'firecrawl' as const;
  private readonly loginWalls = new Map<string, number>();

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
        throw new SearchError(`firecrawl_${err.code}`, e.message, e.status, true, err.message);
      }
      throw err;
    }

    const now = Date.now();
    const walled = (u: string) => {
      const until = this.loginWalls.get(new URL(u).hostname);
      return until !== undefined && until > now;
    };
    for (const r of web) {
      try {
        if (walled(r.url)) sources.push({ url: r.url, merchantName: new URL(r.url).hostname.replace(/^www\./, ''), status: 'skipped', reason: 'Esta página pidió iniciar sesión hace poco. PAUSA no inicia sesión por ti.' });
      } catch {
        /* URL inválida: la descarta el filtro */
      }
    }
    const open = web.filter((r) => {
      try {
        return !walled(r.url);
      } catch {
        return true;
      }
    });
    const { selected, skipped } = selectForScrape(open, term, this.opts.scrapeLimit);
    for (const s of skipped.slice(0, 10)) sources.push({ url: s.url, merchantName: s.merchantName, status: 'skipped', reason: s.score < 2 ? 'No parece una página de productos' : 'Límite de páginas por búsqueda' });
    if (selected.length === 0) {
      warnings.push({ code: 'no_product_pages', message: 'No encontramos fichas de producto claras para esta búsqueda. Prueba con otras palabras.' });
      return { products: [], sources, warnings, incomplete: false, builtQuery: query };
    }

    ctx.emit.status('reviewing', 'Estoy revisando las alternativas disponibles');
    const fetchedAt = new Date().toISOString();
    const products: ProductResult[] = [];
    let failures = 0;
    let announced = false;

    const accept = (p: ProductResult): boolean => {
      // carga progresiva: se envía apenas se valida
      if (!dedupeProducts([...products, p]).includes(p)) return false;
      products.push(p);
      ctx.emit.product(p);
      if (!announced) {
        announced = true;
        ctx.emit.status('found', 'Ya encontré algunas opciones');
      }
      return true;
    };
    const perPage = this.opts.listingItemsPerPage ?? 6;

    ctx.emit.planned?.(selected.map((c) => ({ url: c.url, merchantName: c.merchantName })));
    const failureDetails: string[] = [];

    const sourceFor = (c: (typeof selected)[number], r: PromiseSettledResult<PageOutcome>): SearchSource => {
      if (r.status === 'fulfilled') {
        const v = r.value;
        if (v.kind === 'product') return { url: c.url, merchantName: c.merchantName, status: 'ok', reason: null };
        if (v.kind === 'listing')
          return { url: c.url, merchantName: c.merchantName, status: 'ok', reason: `Lista de la tienda: ${v.products.length} ${v.products.length === 1 ? 'producto' : 'productos'}` };
        if (v.kind === 'login')
          return { url: c.url, merchantName: c.merchantName, status: 'skipped', reason: 'La tienda pide iniciar sesión para ver esta página. PAUSA no inicia sesión por ti.' };
        return { url: c.url, merchantName: c.merchantName, status: 'failed', reason: 'No se pudieron leer datos de producto válidos' };
      }
      const code = r.reason instanceof FirecrawlError ? r.reason.code : 'error';
      return { url: c.url, merchantName: c.merchantName, status: 'failed', reason: code === 'timeout' ? 'Tiempo de espera agotado' : 'No se pudo extraer la página' };
    };

    const readPage = async (c: (typeof selected)[number]): Promise<PageOutcome> => {
      const data = await this.client.scrape(c.url, { productFormat: this.opts.useProductFormat }, ctx.signal);
      const md = data.markdown ?? '';
      const pageUrl = data.metadata?.url ?? data.metadata?.sourceURL ?? c.url;
      // La tienda pide iniciar sesión: PAUSA no inicia sesión ni intenta evitarlo.
      if (looksLikeLoginWall(md)) {
        this.loginWalls.set(new URL(c.url).hostname, Date.now() + LOGIN_WALL_MEMORY_MS);
        return { kind: 'login' };
      }

      // Página de lista (categoría o resultados): cada tarjeta trae su propio nombre, precio y enlace.
      if (countProductLinks(md, pageUrl) >= 3) {
        const items = extractListingItems(md, pageUrl)
          .map((item, i) => ({ item, i, rel: listingRelevance(item.title, term) }))
          .filter((x) => x.rel >= 0.5)
          .sort((a, b) => b.rel - a.rel || Number(a.item.sponsored) - Number(b.item.sponsored) || a.i - b.i);
        const out: ProductResult[] = [];
        for (const { item } of items) {
          if (out.length >= perPage) break;
          const p = productFromListingItem(item, c, pageUrl, fetchedAt);
          if (p && accept(p)) out.push(p);
        }
        // Nunca se toma "el primer precio" de una lista como si fuera el de un producto.
        return out.length ? { kind: 'listing', products: out } : { kind: 'empty' };
      }

      const p = normalizeScrapedProduct(data, c, fetchedAt);
      return p && accept(p) ? { kind: 'product', products: [p] } : { kind: 'empty' };
    };

    const results = await mapLimit(
      selected,
      this.opts.scrapeConcurrency,
      async (c): Promise<PageOutcome> => {
        // Cada página informa su resultado apenas termina: las demás tiendas siguen en curso
        // y lo ya encontrado se conserva aunque otra falle.
        let settled: PromiseSettledResult<PageOutcome>;
        try {
          settled = { status: 'fulfilled', value: await readPage(c) };
        } catch (reason) {
          settled = { status: 'rejected', reason };
        }
        if (!ctx.signal?.aborted) {
          const n = settled.status === 'fulfilled' && 'products' in settled.value ? settled.value.products.length : 0;
          ctx.emit.source?.(sourceFor(c, settled), n);
        }
        if (settled.status === 'rejected') throw settled.reason;
        return settled.value;
      },
      ctx.signal,
    );

    results.forEach((r, i) => {
      const c = selected[i];
      sources.push(sourceFor(c, r));
      if (r.status === 'rejected') {
        failures++;
        failureDetails.push(r.reason instanceof Error ? r.reason.message : String(r.reason));
        if (r.reason instanceof FirecrawlError && r.reason.code === 'quota') warnings.push({ code: 'firecrawl_quota', message: 'Se agotaron los créditos durante la búsqueda.' });
      }
    });

    // Incompleta = alguna tienda falló (no cuenta páginas que simplemente no eran fichas).
    const incomplete = failures > 0;
    if (incomplete) warnings.push({ code: 'incomplete', message: 'Algunas tiendas no pudieron revisarse. La búsqueda puede estar incompleta.' });
    if (ctx.signal?.aborted) throw new SearchError('aborted', ERROR_MESSAGES.aborted.message, 499, false);
    if (products.length === 0 && failures === selected.length) {
      throw new SearchError('firecrawl_scrape_failed', 'No pudimos leer las páginas de las tiendas en este momento.', 502, true, failureDetails.slice(0, 3).join(' | '));
    }
    return { products: dedupeProducts(products), sources, warnings, incomplete, builtQuery: query };
  }
}
