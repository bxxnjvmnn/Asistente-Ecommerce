import { dedupeProducts, findMerchantByUrl, parseQuery, RETAIL_SEARCH_SITES, retailSearchUrl, retailSitesFor, type ProductResult, type SearchRequest, type SearchSource, type SearchWarning } from '@pausa/shared';
import { mapLimit } from '../cache/memoryCache';
import { countProductLinks, extractListingItems, listingRelevance, looksLikeLoginWall } from '../normalization/listingParser';
import { normalizeScrapedProduct, productFromListingItem } from '../normalization/normalizeProduct';
import { PRODUCT_PATH } from '../normalization/patterns';
import { extractStructuredProduct, type StructuredProduct } from '../normalization/structuredData';
import { buildSearchQuery } from '../search/queryBuilder';
import { selectForScrape, type ScoredCandidate } from '../search/resultFilter';
import { SearchError, type ProductSearchProvider, type ProviderContext, type ProviderResult } from '../search/providers';
import { FirecrawlError, type FirecrawlClient } from './client';

export interface FirecrawlProviderOptions {
  searchLimit: number;
  scrapeLimit: number;
  scrapeConcurrency: number;
  useProductFormat: boolean;
  /** Máximo de productos que se toman de una misma página de lista. */
  listingItemsPerPage?: number;
  /** Antigüedad máxima de la copia de Firecrawl (ms). */
  maxAgeMs?: number;
  /**
   * Una ficha individual descargada durante la búsqueda trae sus datos estructurados:
   * se comparten con la confirmación de precios para no gastar otro crédito en ella.
   */
  onStructured?: (url: URL, data: StructuredProduct | null) => void;
  /**
   * Búsqueda directa en el buscador interno de las grandes cadenas (Falabella, Paris, Ripley, Lider…).
   * Sin esta opción se usa solo la búsqueda web de Firecrawl.
   */
  retail?: { limit: number; concurrency: number; timeoutMs: number };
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
/**
 * Tiempos medidos en pruebas reales (2026-12-02, Firecrawl, concurrencia 2): sirven de punto de partida
 * hasta que el servidor mida los suyos. Solo cambian el ORDEN de extracción, nunca qué tiendas se revisan.
 * hites.com: 28,8 s a 35 s (3 de 5 veces agotó el tiempo); entel.cl: 35 s (tiempo agotado).
 */
const MEASURED_LATENCY_MS: Record<string, number> = {
  'www.hites.com': 32_000,
  'www.entel.cl': 35_000,
  // Buscadores internos verificados el 2026-12-03 (shared/src/retailSearch.ts).
  ...Object.fromEntries(RETAIL_SEARCH_SITES.map((s) => [new URL(s.template.replace('{q}', 'x')).hostname, s.observedMs])),
};

/** Tiempo que se recuerda que un sitio pidió iniciar sesión (no se vuelve a gastar una extracción en él). */
const LOGIN_WALL_MEMORY_MS = 60 * 60 * 1000;

export class FirecrawlProvider implements ProductSearchProvider {
  readonly mode = 'firecrawl' as const;
  private readonly loginWalls = new Map<string, number>();
  /** Tiempo de respuesta observado por sitio (media móvil, ms): las tiendas rápidas se piden primero. */
  private readonly latency = new Map<string, number>();

  private hostOf(u: string): string {
    try {
      return new URL(u).hostname;
    } catch {
      return u;
    }
  }

  private recordLatency(url: string, ms: number) {
    const h = this.hostOf(url);
    const prev = this.latency.get(h);
    this.latency.set(h, prev === undefined ? ms : Math.round(prev * 0.6 + ms * 0.4));
    if (this.latency.size > 200) this.latency.delete(this.latency.keys().next().value!);
  }

  /**
   * Orden de extracción: mismas páginas (mismo costo), pero las tiendas que respondieron rápido
   * en búsquedas anteriores van primero, para mostrar el primer resultado antes.
   */
  private byLatency<T extends { url: string }>(pages: T[]): T[] {
    const known = [...this.latency.values()];
    const median = known.length ? known.sort((a, b) => a - b)[Math.floor(known.length / 2)] : 0;
    return pages
      .map((p, i) => ({ p, i, ms: this.latency.get(this.hostOf(p.url)) ?? MEASURED_LATENCY_MS[this.hostOf(p.url)] ?? median }))
      .sort((a, b) => a.ms - b.ms || a.i - b.i)
      .map((x) => x.p);
  }

  constructor(
    private readonly client: FirecrawlClient,
    private readonly opts: FirecrawlProviderOptions,
  ) {}

  async search(req: SearchRequest, ctx: ProviderContext): Promise<ProviderResult> {
    const { term, query } = buildSearchQuery(req);
    const t0 = Date.now();
    let searchMs: number | null = null;
    let firstProductMs: number | null = null;
    const warnings: SearchWarning[] = [];
    const sources: SearchSource[] = [];

    const now = Date.now();
    const walled = (u: string) => {
      const until = this.loginWalls.get(new URL(u).hostname);
      return until !== undefined && until > now;
    };

    // 1) Grandes cadenas: se abre el buscador interno de cada tienda que vende esa categoría.
    const plan = this.opts.retail ? retailSitesFor(parseQuery(req.query).category) : null;
    const retailCandidates: ScoredCandidate[] = [];
    if (plan) {
      ctx.emit.status('searching', `Estoy buscando en ${plan.sites.length} grandes tiendas de Chile`);
      for (const site of plan.sites.slice(0, this.opts.retail!.limit)) {
        const url = retailSearchUrl(site, term);
        if (walled(url)) {
          sources.push({ url, merchantName: site.name, status: 'skipped', reason: 'Esta tienda pidió iniciar sesión hace poco. PAUSA no inicia sesión por ti.', durationMs: null });
          continue;
        }
        retailCandidates.push({ url, title: `Resultados de "${term}" en ${site.name}`, description: '', host: new URL(url).hostname, merchantId: site.merchantId, merchantName: site.name, known: true, score: 10, reason: 'Buscador interno de la tienda' });
      }
    }
    const retailUrls = new Set(retailCandidates.map((c) => c.url));

    // 2) Búsqueda web de Firecrawl: sin búsqueda directa, o como complemento (supermercado, farmacia, movilidad…).
    let web: Awaited<ReturnType<FirecrawlClient['search']>> = [];
    if (!plan || plan.complementWeb) {
      if (!plan) ctx.emit.status('searching', 'Estoy buscando productos en diferentes tiendas');
      try {
        web = await this.client.search({ query, limit: this.opts.searchLimit }, ctx.signal);
      } catch (err) {
        // Si ya hay tiendas directas, una falla de la búsqueda web no detiene la búsqueda.
        if (!retailCandidates.length) {
          if (err instanceof FirecrawlError) {
            const e = ERROR_MESSAGES[err.code] ?? { status: 502, message: 'No pudimos completar la búsqueda real.' };
            throw new SearchError(`firecrawl_${err.code}`, e.message, e.status, true, err.message);
          }
          throw err;
        }
        warnings.push({ code: 'web_search_failed', message: 'No pude completar la búsqueda en otras tiendas; muestro lo de las grandes cadenas.' });
      }
      // Las cadenas que ya se revisan directamente no se repiten.
      const direct = new Set(retailCandidates.map((c) => c.merchantId));
      web = web.filter((r) => !direct.has(findMerchantByUrl(r.url)?.id ?? ''));
    }
    searchMs = Date.now() - t0;

    for (const r of web) {
      try {
        if (walled(r.url)) sources.push({ url: r.url, merchantName: new URL(r.url).hostname.replace(/^www\./, ''), status: 'skipped', reason: 'Esta página pidió iniciar sesión hace poco. PAUSA no inicia sesión por ti.', durationMs: null });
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
    const picked = web.length ? selectForScrape(open, term, this.opts.scrapeLimit) : { selected: [], skipped: [] };
    const selected = this.byLatency([...retailCandidates, ...picked.selected]);
    const skipped = picked.skipped;
    for (const s of skipped.slice(0, 10)) sources.push({ url: s.url, merchantName: s.merchantName, status: 'skipped', reason: s.score < 2 ? 'No parece una página de productos' : 'Límite de páginas por búsqueda', durationMs: null });
    if (selected.length === 0) {
      warnings.push({ code: 'no_product_pages', message: 'No encontramos fichas de producto claras para esta búsqueda. Prueba con otras palabras.' });
      return { products: [], sources, warnings, incomplete: false, builtQuery: query, timings: { searchMs, firstProductMs, totalMs: Date.now() - t0 } };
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
      firstProductMs ??= Date.now() - t0;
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

    const durations = new Map<string, number>();
    const sourceFor = (c: (typeof selected)[number], r: PromiseSettledResult<PageOutcome>): SearchSource => ({ ...sourceBase(c, r), durationMs: durations.get(c.url) ?? null });
    const sourceBase = (c: (typeof selected)[number], r: PromiseSettledResult<PageOutcome>): Omit<SearchSource, 'durationMs'> => {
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
      // Si la dirección parece una ficha individual, se piden también sus datos estructurados (sin costo extra).
      const looksLikeProduct = PRODUCT_PATH.some((re) => re.test(new URL(c.url).pathname));
      const isRetail = retailUrls.has(c.url);
      const data = await this.client.scrape(
        c.url,
        // Página de resultados: no necesita el formato `product` (es para fichas) y puede tardar más.
        { productFormat: isRetail ? false : this.opts.useProductFormat, rawHtml: looksLikeProduct, maxAgeMs: this.opts.maxAgeMs, timeoutMs: isRetail ? this.opts.retail?.timeoutMs : undefined },
        ctx.signal,
      );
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
      if (p && looksLikeProduct && data.rawHtml && this.opts.onStructured && p.productUrl) {
        try {
          this.opts.onStructured(new URL(p.productUrl), extractStructuredProduct(data.rawHtml));
        } catch {
          /* dirección inválida: no se comparte */
        }
      }
      return p && accept(p) ? { kind: 'product', products: [p] } : { kind: 'empty' };
    };

    const results = await mapLimit(
      selected,
      retailCandidates.length ? Math.max(this.opts.scrapeConcurrency, this.opts.retail!.concurrency) : this.opts.scrapeConcurrency,
      async (c): Promise<PageOutcome> => {
        // Cada página informa su resultado apenas termina: las demás tiendas siguen en curso
        // y lo ya encontrado se conserva aunque otra falle.
        let settled: PromiseSettledResult<PageOutcome>;
        const started = Date.now();
        try {
          settled = { status: 'fulfilled', value: await readPage(c) };
        } catch (reason) {
          settled = { status: 'rejected', reason };
        }
        // También cuenta lo que tardó una tienda que falló por tiempo de espera: la próxima vez va al final.
        durations.set(c.url, Date.now() - started);
        if (!ctx.signal?.aborted) this.recordLatency(c.url, durations.get(c.url)!);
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
    const timings = { searchMs, firstProductMs, totalMs: Date.now() - t0 };
    console.info(`[pausa] búsqueda real "${term}": ${products.length} productos · búsqueda web ${searchMs} ms · primer producto ${firstProductMs ?? '—'} ms · total ${timings.totalMs} ms · ${selected.length} páginas, ${failures} con error`);
    return { products: dedupeProducts(products), sources, warnings, incomplete, builtQuery: query, timings };
  }
}
