import { explainPriceCheck, findMerchantByHost, type PriceCheckRequest, type PriceCheckResponse } from '@pausa/shared';
import { checkPublicHttpUrl } from '../../security/urlSafety';
import { MemoryCache } from '../cache/memoryCache';
import { FirecrawlError, type FirecrawlClient } from '../firecrawl/client';
import { looksLikeLoginWall } from '../normalization/listingParser';
import { PRODUCT_PATH } from '../normalization/patterns';
import { extractStructuredProduct, type StructuredProduct } from '../normalization/structuredData';
import { SearchError } from '../search/providers';

type CachedCheck = Pick<PriceCheckResponse, 'url' | 'pagePrices' | 'availability' | 'pageTitle' | 'pageModel' | 'pageBrand' | 'pageSeller' | 'checkedAt'>;

/**
 * Confirma el precio en la ficha individual de un comercio conocido.
 * No es un proxy: solo acepta fichas de producto de comercios del registro (https),
 * consume 1 crédito por ficha nueva y nunca devuelve el HTML al navegador.
 */
export class PriceCheckService {
  private readonly cache: MemoryCache<CachedCheck>;

  constructor(
    private readonly client: FirecrawlClient,
    cacheTtlSeconds: number,
  ) {
    this.cache = new MemoryCache<CachedCheck>(cacheTtlSeconds * 1000);
  }

  static validateUrl(raw: string): URL {
    const check = checkPublicHttpUrl(raw, { requireHttps: true });
    if (!check.ok) throw new SearchError('invalid_url', 'La dirección no es válida o no usa conexión segura (https).', 400, false);
    const url = check.url;
    if (!findMerchantByHost(url.hostname)) throw new SearchError('unknown_merchant', 'Solo se pueden confirmar precios de comercios conocidos por PAUSA.', 400, false);
    if (!PRODUCT_PATH.some((re) => re.test(url.pathname))) throw new SearchError('not_product_page', 'La dirección no parece la ficha de un producto.', 400, false);
    return url;
  }

  private unavailable(url: URL, message: string): PriceCheckResponse {
    return { url: url.toString(), status: 'unavailable', pagePrice: null, pagePrices: [], availability: 'unknown', pageTitle: null, pageModel: null, pageBrand: null, pageSeller: null, checkedAt: new Date().toISOString(), cached: false, message };
  }

  private static key(url: URL): string {
    return `${url.hostname}${url.pathname}`;
  }

  /**
   * Guarda los datos estructurados de una ficha ya descargada (por ejemplo, durante la búsqueda),
   * para que confirmar ese precio no consuma otro crédito mientras dure la caché.
   */
  remember(url: URL, sd: StructuredProduct | null): CachedCheck {
    const base: CachedCheck = {
      url: url.toString(),
      pagePrices: sd?.prices ?? [],
      availability: sd?.availability ?? 'unknown',
      pageTitle: sd?.name ?? null,
      pageModel: sd?.model ?? null,
      pageBrand: sd?.brand ?? null,
      pageSeller: sd?.seller ?? null,
      checkedAt: new Date().toISOString(),
    };
    this.cache.set(PriceCheckService.key(url), base);
    return base;
  }

  async check(req: PriceCheckRequest, signal?: AbortSignal): Promise<PriceCheckResponse> {
    const url = PriceCheckService.validateUrl(req.url);
    const key = PriceCheckService.key(url);
    let base = this.cache.get(key);
    const cached = Boolean(base);
    if (!base) {
      let data;
      try {
        data = await this.client.scrape(url.toString(), { productFormat: false, rawHtml: true, maxAgeMs: 0 }, signal);
      } catch (err) {
        if (err instanceof FirecrawlError && (err.code === 'auth' || err.code === 'quota' || err.code === 'not_configured')) {
          throw new SearchError(`firecrawl_${err.code}`, 'El servicio para confirmar precios no está disponible en este momento.', 503, false, err.message);
        }
        if (signal?.aborted) throw new SearchError('aborted', 'La confirmación fue cancelada.', 499, false);
        return this.unavailable(url, 'No pudimos abrir la ficha en este momento. Revisa el precio directamente en la tienda antes de pagar.');
      }
      if (looksLikeLoginWall(data.markdown ?? '')) {
        return this.unavailable(url, 'La tienda pide iniciar sesión para ver la ficha. PAUSA no inicia sesión por ti: revisa el precio en la tienda.');
      }
      base = this.remember(url, extractStructuredProduct(data.rawHtml ?? ''));
    }
    return { ...base, ...explainPriceCheck(req.expectedPrice, base.pagePrices, base.availability), cached };
  }
}
