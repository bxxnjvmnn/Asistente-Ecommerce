import {
  canonicalKey,
  detectCategory,
  evidencedEaseFeatures,
  extractModel,
  findMerchantByHost,
  ProductResultSchema,
  type PriceCondition,
  type ProductResult,
  type SellerType,
} from '@pausa/shared';
import { createHash } from 'node:crypto';
import { firstString, toPlainText } from '../../security/sanitize';
import { safeUrlOrNull } from '../../security/urlSafety';
import { FirecrawlProductSchema, type FirecrawlScrapeData } from '../firecrawl/client';
import type { ScoredCandidate } from '../search/resultFilter';
import type { ListingItem } from './listingParser';
import { PRODUCT_PATH, priceRegex } from './patterns';

/**
 * Convierte la respuesta de Firecrawl en un ProductResult validado.
 * Principios:
 *  - Lo desconocido queda en null. No se inventan datos.
 *  - Se prefiere el formato "product" (estructurado); el markdown es respaldo heurístico.
 *  - Precios exclusivos con tarjeta van en priceConditions, no como precio principal.
 */

const PRICE_RE = priceRegex();
const CARD_RE = /(tarjeta|\bcmr\b|cencosud|exclusiv|con tc\b|precio ripley)/i;
const ORIGINAL_RE = /(normal|antes|precio original|precio lista|precio referencia|ahorra)/i;

export function parseClp(raw: string): number | null {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return null;
  const n = Number(digits);
  return Number.isFinite(n) && n > 0 && n < 100_000_000 ? n : null;
}

function moneyAmount(v: unknown): number | null {
  if (typeof v === 'number' && v > 0) return Math.round(v);
  if (v && typeof v === 'object') {
    const o = v as { amount?: unknown; formatted?: unknown };
    if (typeof o.amount === 'number' && o.amount > 0) return Math.round(o.amount);
    if (typeof o.formatted === 'string') return parseClp(o.formatted);
  }
  return null;
}

interface MarkdownPrices {
  price: number | null;
  originalPrice: number | null;
  conditions: PriceCondition[];
}

/** Heurística sobre el texto de la ficha. Toma solo las primeras líneas con precio (zona principal). */
export function extractPricesFromMarkdown(md: string): MarkdownPrices {
  const lines = md.split('\n').slice(0, 250);
  const conditions: PriceCondition[] = [];
  let price: number | null = null;
  let originalPrice: number | null = null;
  let seen = 0;
  for (let i = 0; i < lines.length && seen < 6; i++) {
    const line = lines[i];
    const matches = [...line.matchAll(PRICE_RE)];
    if (!matches.length) continue;
    seen++;
    // contexto: la línea y la anterior (muchas fichas ponen la etiqueta arriba del precio)
    const ctx = `${lines[i - 1] ?? ''} ${line}`;
    const value = parseClp(matches[0][1]);
    if (value === null) continue;
    if (/(despacho|env[ií]o|cuota|mensual|sobre \$|desde \$|por compras)/i.test(line)) continue;
    if (CARD_RE.test(ctx) && !/internet|oferta/i.test(line)) {
      if (conditions.length < 3) conditions.push({ label: toPlainText(ctx, 120) ?? 'Precio con condición', price: value, requiresStoreCard: true });
      continue;
    }
    if (ORIGINAL_RE.test(ctx) || /~~/.test(line)) {
      originalPrice ??= value;
      continue;
    }
    price ??= value;
  }
  if (originalPrice !== null && price !== null && originalPrice <= price) originalPrice = null;
  return { price, originalPrice, conditions };
}

function extractSeller(md: string): string | null {
  const m = md.match(/vendido (?:y despachado )?por:?\s*\**\s*([^\n|*]{2,60})/i);
  return m ? toPlainText(m[1], 60) : null;
}

function extractShipping(md: string): { cost: number | null; home: boolean | null; pickup: boolean | null; estimate: string | null; note: string | null } {
  const text = md.slice(0, 20_000);
  let cost: number | null = null;
  let note: string | null = null;
  const free = text.match(/(despacho|env[ií]o) gratis[^\n]{0,60}/i);
  if (free) {
    // "Despacho gratis por compras sobre $X" es condicional: no lo tratamos como gratis.
    if (/(sobre|desde|por compras|superiores|mayores)/i.test(free[0])) note = toPlainText(free[0], 120);
    else cost = 0;
  }
  const home = /(despacho|env[ií]o) a domicilio/i.test(text) ? true : null;
  const pickup = /(retiro en (tienda|un punto|punto)|retira en tienda|click ?& ?collect)/i.test(text) ? true : null;
  const est = text.match(/(llega|recíbelo|recibelo|entrega)[^\n]{0,50}(mañana|hoy|\d+ (d[ií]as|horas)|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)[^\n]{0,20}/i);
  return { cost, home, pickup, estimate: est ? toPlainText(est[0], 100) : null, note };
}

function extractFeatures(md: string, productDescription: string | null): string[] {
  const out: string[] = [];
  const lines = md.split('\n');
  let inSpecs = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (/^#{1,4}\s|^\*\*[^*]+\*\*$/.test(line)) {
      inSpecs = /(especificaci|caracter[ií]stica|ficha t[eé]cnica|detalles|descripci[oó]n)/i.test(line);
      continue;
    }
    const bullet = /^[-*•]\s+(.{3,140})$/.exec(line);
    const pair = /^\|?\s*([^|]{2,40})\s*\|\s*([^|]{1,80})\s*\|?$/.exec(line);
    let text: string | null = null;
    if (bullet && (inSpecs || /:/.test(bullet[1]))) text = bullet[1];
    else if (pair && inSpecs && !/^-+$/.test(pair[2].trim())) text = `${pair[1].trim()}: ${pair[2].trim()}`;
    if (text) {
      const clean = toPlainText(text, 140);
      if (clean && !/\$\s?\d/.test(clean) && !out.includes(clean)) out.push(clean);
    }
    if (out.length >= 12) break;
  }
  if (out.length === 0 && productDescription) {
    for (const part of productDescription.split(/[.;\n]/)) {
      const clean = toPlainText(part, 140);
      if (clean && clean.length > 8) out.push(clean);
      if (out.length >= 5) break;
    }
  }
  return out;
}

export function normalizeScrapedProduct(data: FirecrawlScrapeData, candidate: ScoredCandidate, fetchedAt: string): ProductResult | null {
  const md = data.markdown ?? '';
  const productParsed = FirecrawlProductSchema.safeParse(data.product ?? {});
  const product = productParsed.success ? productParsed.data : {};
  const meta = data.metadata ?? {};

  if (typeof meta.statusCode === 'number' && (meta.statusCode < 200 || meta.statusCode >= 400)) return null;

  const finalUrl = safeUrlOrNull(meta.url ?? candidate.url) ?? safeUrlOrNull(candidate.url);
  if (!finalUrl) return null;
  const host = new URL(finalUrl).hostname;
  // Si la página redirigió a otro dominio, el comercio es el del destino final.
  const known = findMerchantByHost(host);

  const title = toPlainText(product.title ?? firstString(meta.title) ?? candidate.title, 300);
  if (!title) return null;
  const description = toPlainText(product.description ?? firstString(meta.description) ?? candidate.description, 600);
  const brand = toPlainText(product.brand, 120);

  // Precio: formato product primero; markdown como respaldo.
  const variant = product.variants?.[0];
  let price = moneyAmount(variant?.price);
  let originalPrice = moneyAmount(variant?.compareAtPrice) ?? moneyAmount(variant?.originalPrice);
  const mdPrices = extractPricesFromMarkdown(md);
  if (price === null) price = mdPrices.price;
  if (originalPrice === null) originalPrice = mdPrices.originalPrice;
  if (originalPrice !== null && price !== null && originalPrice <= price) originalPrice = null;
  const currencyRaw = variant?.price && typeof variant.price === 'object' ? (variant.price as { currency?: string | null }).currency : null;
  const currency = currencyRaw ?? (price !== null ? 'CLP' : null);
  if (currency && currency !== 'CLP') return null; // solo comparamos precios en pesos chilenos

  let availability: ProductResult['availability'] = 'unknown';
  if (variant?.availability?.inStock === true) availability = 'in_stock';
  else if (variant?.availability?.inStock === false) availability = 'out_of_stock';
  else if (/(agotado|sin stock|no disponible)/i.test(md.slice(0, 8000))) availability = 'out_of_stock';
  else if (/(stock disponible|en stock|disponible para despacho)/i.test(md.slice(0, 8000))) availability = 'in_stock';

  const sellerName = extractSeller(md);
  let sellerType: SellerType = 'unknown';
  if (sellerName && known && sellerName.toLowerCase().includes(known.name.toLowerCase())) sellerType = 'retailer';
  else if (sellerName && known?.isMarketplace) sellerType = 'marketplace_seller';

  const shipping = extractShipping(md);
  const features = extractFeatures(md, description);
  const model = toPlainText(product.model ?? product.mpn, 60) ?? extractModel(title);
  const images = product.images?.map((i) => (typeof i === 'string' ? i : i.url ?? null)) ?? [];
  const imageUrl = safeUrlOrNull(images[0] ?? product.image ?? firstString(meta.ogImage) ?? firstString(meta['og:image']), { requireHttps: true });

  // Una página que no es ficha y sin precio estructurado: si el texto trae muchos precios es una lista
  // que no se pudo leer; si no trae precio y el comercio es desconocido, no hay un producto verificable.
  // Nunca se toma "el primer precio" de una lista como si fuera el de un producto.
  if (moneyAmount(variant?.price) === null) {
    const path = new URL(finalUrl).pathname;
    const productPath = PRODUCT_PATH.some((re) => re.test(path)) && !/\/(collections?|categor[ií]a|category|c|lista|listas|busqueda|search)\//i.test(path);
    const priceLines = md.split('\n').filter((l) => priceRegex().test(l)).length;
    if (!productPath && priceLines >= 4) return null;
  }
  // Tienda desconocida y sin precio: no hay nada verificable que mostrar
  // (caso real: "Polar y Polerones - Hombre - black", una categoría con ruta .html).
  if (price === null && !known) return null;

  const priceConditions = [...mdPrices.conditions];
  if (shipping.note) priceConditions.push({ label: shipping.note, price: null, requiresStoreCard: false });

  const draft: ProductResult = {
    id: `fc_${createHash('sha1').update(finalUrl).digest('hex').slice(0, 16)}`,
    title,
    brand,
    model,
    canonicalKey: '',
    priceHistory: [{ price, observedAt: fetchedAt, sourceType: 'firecrawl' }],
    category: detectCategory(`${title} ${product.category ?? ''}`),
    description,
    price,
    originalPrice,
    currency,
    merchant: {
      id: known?.id ?? candidate.merchantId,
      name: known?.name ?? candidate.merchantName,
      domain: host.replace(/^www\./, ''),
      isMarketplace: known?.isMarketplace ?? null,
    },
    seller: { name: sellerName, type: sellerType },
    productUrl: finalUrl,
    imageUrl,
    availability,
    shippingCost: shipping.cost,
    deliveryEstimate: shipping.estimate,
    homeDelivery: shipping.home,
    storePickup: shipping.pickup,
    features,
    accessibilityFeatures: [],
    sourceUrl: safeUrlOrNull(meta.sourceURL ?? candidate.url),
    fetchedAt,
    priceConditions: priceConditions.slice(0, 10),
    sourceType: 'firecrawl',
    sponsored: false,
  };
  draft.canonicalKey = canonicalKey(draft);
  // Solo características de accesibilidad respaldadas por el texto de la ficha.
  draft.accessibilityFeatures = evidencedEaseFeatures(draft);

  const parsed = ProductResultSchema.safeParse(draft);
  return parsed.success ? parsed.data : null;
}

/**
 * Producto leído desde la lista de una tienda (página de categoría o resultados).
 * Solo trae lo que la tarjeta muestra: nombre, precio, enlace e imagen. Despacho,
 * disponibilidad y vendedor quedan en null/unknown salvo que la tarjeta los diga.
 */
export function productFromListingItem(item: ListingItem, candidate: ScoredCandidate, pageUrl: string, fetchedAt: string): ProductResult | null {
  const host = new URL(item.url).hostname;
  const known = findMerchantByHost(host);
  let sellerType: SellerType = 'unknown';
  if (item.sellerName && known && item.sellerName.toLowerCase().includes(known.name.toLowerCase())) sellerType = 'retailer';
  else if (item.sellerName && known?.isMarketplace) sellerType = 'marketplace_seller';

  const draft: ProductResult = {
    id: `fc_${createHash('sha1').update(item.url).digest('hex').slice(0, 16)}`,
    title: item.title,
    brand: item.brand,
    model: extractModel(item.title),
    canonicalKey: '',
    priceHistory: [{ price: item.price, observedAt: fetchedAt, sourceType: 'firecrawl' }],
    category: detectCategory(item.title),
    description: null,
    price: item.price,
    originalPrice: item.originalPrice,
    currency: 'CLP',
    merchant: {
      id: known?.id ?? candidate.merchantId,
      name: known?.name ?? candidate.merchantName,
      domain: host.replace(/^www\./, ''),
      isMarketplace: known?.isMarketplace ?? null,
    },
    seller: { name: item.sellerName, type: sellerType },
    productUrl: item.url,
    imageUrl: item.imageUrl,
    availability: 'unknown',
    shippingCost: null,
    deliveryEstimate: null,
    homeDelivery: null,
    storePickup: null,
    features: [],
    accessibilityFeatures: [],
    sourceUrl: safeUrlOrNull(pageUrl),
    fetchedAt,
    priceConditions: item.conditions.slice(0, 10),
    sourceType: 'firecrawl',
    sponsored: item.sponsored,
  };
  draft.canonicalKey = canonicalKey(draft);
  const parsed = ProductResultSchema.safeParse(draft);
  return parsed.success ? parsed.data : null;
}
