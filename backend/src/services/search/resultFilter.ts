import { findMerchantByHost, merchantNameFromHost, registrableDomain, tokenize } from '@pausa/shared';
import { checkPublicHttpUrl } from '../../security/urlSafety';
import type { FirecrawlWebResult } from '../firecrawl/client';
import { PRODUCT_PATH } from '../normalization/listingParser';

/** Sitios que no venden productos (enciclopedias, redes, noticias, videos, foros). */
const NON_COMMERCE = [
  'wikipedia.org', 'youtube.com', 'facebook.com', 'instagram.com', 'tiktok.com', 'twitter.com', 'x.com',
  'reddit.com', 'pinterest.com', 'linkedin.com', 'emol.com', 'latercera.com', 'biobiochile.cl', 'cooperativa.cl',
  't13.cl', '24horas.cl', 'meganoticias.cl', 'cnnchile.com', 'xataka.com', 'xataka.cl', 'sernac.cl', 'reclamos.cl',
  'quora.com', 'amazon.com', 'aliexpress.com', 'temu.com', 'shein.com', 'google.com', 'gob.cl', 'medium.com',
];

/**
 * Comparadores de precios: no venden. Knasta se usó solo como referencia de diseño;
 * PAUSA no extrae sus datos y siempre enlaza a la tienda que vende.
 */
const PRICE_AGGREGATORS = ['knasta.cl', 'solotodo.cl', 'solotodo.com', 'comparaprecios.cl', 'preciosmundi.com', 'pricenetwork.cl'];

/** Páginas de categoría o listado de una tienda: sirven, porque PAUSA lee cada tarjeta de producto. */
const LISTING_PATH = [
  /\/search/i, /\/buscar/i, /\/busqueda/i, /[?&](q|ntt|query|search)=/i, /\/category\//i, /\/categoria/i,
  /\/c\/[^/]+\/?$/i, /\/lista/i, /\/browse\//i, /\/collections?\/[^/]+\/?$/i, /\/tienda\/?$/i, /\/ofertas\/?$/i, /\/marcas?\//i,
];
/** Artículos y comparativas: no venden, se descartan. */
const ARTICLE_PATH = [/\/blogs?\//i, /\/noticias?\//i, /\/(comparativa|ranking|mejores|guia|review)/i];

export interface ScoredCandidate {
  url: string;
  title: string;
  description: string;
  host: string;
  merchantId: string;
  merchantName: string;
  known: boolean;
  score: number;
  reason: string;
}

export function scoreCandidate(r: FirecrawlWebResult, term: string): ScoredCandidate | null {
  const check = checkPublicHttpUrl(r.url);
  if (!check.ok) return null;
  const url = check.url;
  const host = url.hostname.toLowerCase();
  const reg = registrableDomain(host);
  if ([...NON_COMMERCE, ...PRICE_AGGREGATORS].some((d) => reg === d || host.endsWith(`.${d}`))) return null;

  const merchant = findMerchantByHost(host);
  const path = `${url.pathname}${url.search}`;
  let score = 0;
  const reasons: string[] = [];
  if (merchant) {
    score += 2;
    reasons.push('comercio conocido');
  }
  if (PRODUCT_PATH.some((re) => re.test(path))) {
    score += 3;
    reasons.push('ruta de ficha de producto');
  }
  if (ARTICLE_PATH.some((re) => re.test(path))) {
    score -= 6;
    reasons.push('parece artículo o comparativa');
  } else if (LISTING_PATH.some((re) => re.test(path))) {
    // Un listado vale menos que una ficha, pero de él se leen varios productos con su precio.
    score -= 0.5;
    reasons.push('lista de productos');
  }
  if (url.pathname === '/' || url.pathname === '') score -= 5;
  if (url.protocol === 'https:') score += 0.5;

  const titleTokens = new Set(tokenize(`${r.title ?? ''} ${url.pathname.replace(/[-_/]/g, ' ')}`));
  const termTokens = tokenize(term);
  const overlap = termTokens.length ? termTokens.filter((t) => titleTokens.has(t)).length / termTokens.length : 0;
  score += overlap * 3;
  if (/\$\s?\d/.test(`${r.title} ${r.description}`)) score += 1;

  return {
    url: url.toString(),
    title: r.title ?? '',
    description: r.description ?? '',
    host,
    merchantId: merchant?.id ?? reg.replace(/[^a-z0-9]/g, ''),
    merchantName: merchant?.name ?? merchantNameFromHost(host),
    known: Boolean(merchant),
    score,
    reason: reasons.join(', ') || 'resultado web',
  };
}

/**
 * Elige qué páginas extraer en detalle: prioriza fichas de producto y diversifica comercios
 * (máximo 2 por comercio) para comparar entre tiendas.
 */
export function selectForScrape(results: FirecrawlWebResult[], term: string, limit: number): { selected: ScoredCandidate[]; skipped: ScoredCandidate[] } {
  const seen = new Set<string>();
  const scored = results
    .map((r) => scoreCandidate(r, term))
    .filter((c): c is ScoredCandidate => c !== null)
    .filter((c) => {
      const k = c.url.replace(/[?#].*$/, '').replace(/\/$/, '');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => b.score - a.score);

  const selected: ScoredCandidate[] = [];
  const perMerchant = new Map<string, number>();
  for (const c of scored) {
    if (selected.length >= limit) break;
    if (c.score < 2) continue;
    const n = perMerchant.get(c.merchantId) ?? 0;
    if (n >= 2) continue;
    perMerchant.set(c.merchantId, n + 1);
    selected.push(c);
  }
  return { selected, skipped: scored.filter((c) => !selected.includes(c)) };
}
