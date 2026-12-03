import { formatCLP } from '../format';
import type { ProductResult } from '../schemas/product';
import { normalizeText, sameTerm, tokenize } from '../text';
import { classifyListing, PRODUCT_KIND_LABELS, type ProductKind } from '../productKind';
import type { ProductVerification } from '../verify/assess';

/**
 * Motor determinista de recomendación.
 *
 * Los pesos son una HEURÍSTICA INICIAL, no un resultado validado científicamente.
 * La relevancia comercial se mantiene separada de las advertencias antifraude:
 * este puntaje nunca indica que un vendedor sea "seguro".
 */
export interface RankingWeights {
  need: number;
  price: number;
  features: number;
  shipping: number;
  ease: number;
  availability: number;
}

export const DEFAULT_WEIGHTS: RankingWeights = { need: 0.35, price: 0.25, features: 0.2, shipping: 0.1, ease: 0.1, availability: 0.05 };

export interface RankingCriteria {
  query: string;
  budgetMax: number | null;
  requiredFeatures: string[];
  preferences: {
    easyToUse?: boolean;
    homeDelivery?: boolean;
    physicalButtons?: boolean;
    largeText?: boolean;
    cheap?: boolean;
  };
  weights?: Partial<RankingWeights>;
  /** Resultado de revisar la ficha individual (verificación automática o manual), por id. */
  verifications?: Record<string, ProductVerification>;
}

export interface RankedProduct {
  product: ProductResult;
  score: number;
  breakdown: Record<keyof RankingWeights, number>;
  /** true = dentro, false = sobre el presupuesto, null = sin precio para comprobarlo. */
  withinBudget: boolean | null;
  /** Motivos verificables (vienen de los datos de la tienda). */
  reasons: string[];
  /** Datos faltantes que podrían cambiar la recomendación. */
  missingInfo: string[];
  /** Si no se recomienda, por qué. */
  excludedReason: string | null;
  /** Avisos importantes que vienen del texto de la tienda (ej.: producto reacondicionado). */
  notices: string[];
  /** Precio + despacho, solo cuando la tienda informa ambos; si no, null (nunca se estima). */
  totalCost: number | null;
  /** Revisión de la ficha individual, si se hizo. */
  verification: ProductVerification | null;
  explanation: string;
  /** Producto principal, accesorio, repuesto, instalación, complementario o reacondicionado (según el título). */
  kind?: ProductKind;
  /** Precio muy por debajo del resto: necesita revisar su ficha antes de recomendarlo. */
  priceOutlier?: boolean;
}

const EASE_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /bot(o|ó)n(es)? f(i|í)sic|perillas?|dial|teclas? (grandes|f(i|í)sicas)/i, label: 'botones físicos' },
  { re: /letras? grandes?|n(u|ú)meros? grandes?|pantalla grande|fuente grande/i, label: 'letras o pantalla grandes' },
  { re: /f(a|á)cil de usar|uso sencillo|uso simple|intuitiv|un solo bot(o|ó)n/i, label: 'uso sencillo según la tienda' },
  { re: /bot(o|ó)n sos|bot(o|ó)n de emergencia/i, label: 'botón de emergencia' },
  { re: /control por voz|asistente de voz|lectura en voz alta/i, label: 'control por voz' },
  { re: /compatible con aud(i|í)fonos|hac m\d|volumen alto|alto volumen/i, label: 'volumen alto o compatibilidad con audífonos' },
  { re: /liviano|ligero|plegable/i, label: 'liviano o plegable' },
  { re: /apagado autom(a|á)tico|corte autom(a|á)tico/i, label: 'apagado automático' },
];

function productText(p: ProductResult): string {
  return [p.title, p.brand ?? '', p.category ?? '', p.description ?? '', ...p.features, ...p.accessibilityFeatures].join(' \n ');
}

/** Características de facilidad de uso respaldadas por el texto de la tienda. */
export function evidencedEaseFeatures(p: ProductResult): string[] {
  const text = productText(p);
  return EASE_PATTERNS.filter((e) => e.re.test(text)).map((e) => e.label);
}

export function hasPhysicalButtonsEvidence(p: ProductResult): boolean {
  return EASE_PATTERNS[0].re.test(productText(p));
}

function featureMatches(p: ProductResult, feature: string): boolean {
  const text = normalizeText(productText(p));
  const f = normalizeText(feature);
  if (f === 'botones fisicos') return hasPhysicalButtonsEvidence(p);
  if (f === 'letras grandes') return EASE_PATTERNS[1].re.test(productText(p));
  const numeric = f.match(/^(\d+(?:[.,]\d+)?) (kg|pulgadas|litros|gb)$/);
  if (numeric) {
    const n = numeric[1].replace(',', '.');
    const unitRe: Record<string, string> = { kg: '(kg|kilos?)', pulgadas: '(pulgadas?|"|”|\'\')', litros: '(l|lts?|litros?)', gb: 'gb' };
    return new RegExp(`\\b${n.replace('.', '[.,]')}\\s*${unitRe[numeric[2]]}`, 'i').test(text);
  }
  return text.includes(f);
}

const OUTLIER_RATIO = 0.25;
export const PRICE_OUTLIER_NOTICE = 'Su precio es mucho menor que el de las demás opciones de esta búsqueda. PAUSA revisa su ficha antes de recomendarlo; confirma en la tienda que sea el producto completo y no un accesorio, un repuesto o un servicio.';
export const PRICE_OUTLIER_CONFIRMED_NOTICE = 'La ficha de la tienda confirma este precio, mucho menor que el de las demás opciones. Revisa que sea el producto completo y no un accesorio o un repuesto.';

function needScore(p: ProductResult, query: string): number {
  const q = tokenize(query);
  if (q.length === 0) return 0.5;
  // Con sinónimos de las tiendas: "Smart TV 55''" cuenta como "televisor" (antes quedaba con necesidad 0).
  const titleTokens = tokenize(`${p.title} ${p.category ?? ''}`);
  const allTokens = tokenize(productText(p));
  let s = 0;
  for (const t of q) {
    if (titleTokens.some((w) => sameTerm(t, w))) s += 1;
    else if (allTokens.some((w) => sameTerm(t, w))) s += 0.5;
  }
  return Math.min(1, s / q.length);
}

function joinEs(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}

export function rankProducts(products: ProductResult[], criteria: RankingCriteria): RankedProduct[] {
  const w = { ...DEFAULT_WEIGHTS, ...criteria.weights };
  if (criteria.preferences.cheap) w.price += 0.1;
  if (criteria.preferences.easyToUse || criteria.preferences.physicalButtons || criteria.preferences.largeText) w.ease += 0.1;
  if (criteria.preferences.homeDelivery) w.shipping += 0.05;
  const total = w.need + w.price + w.features + w.shipping + w.ease + w.availability;

  const prices = products.map((p) => p.price).filter((v): v is number => v !== null);
  const minP = prices.length ? Math.min(...prices) : 0;
  const maxP = prices.length ? Math.max(...prices) : 0;
  // Precio muy por debajo del resto: en las tiendas reales suele ser un accesorio, un repuesto o un servicio
  // ("Llave al muro lavadora" $16.990 entre lavadoras de $300.000; caso real 2026-12-03).
  const sorted = [...prices].sort((a, b) => a - b);
  const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
  const isPriceOutlier = (v: number | null) => v !== null && sorted.length >= 5 && v < median * OUTLIER_RATIO;

  const ranked = products.map<RankedProduct>((p) => {
    const reasons: string[] = [];
    const missingInfo: string[] = [];
    let excludedReason: string | null = null;

    // Presupuesto: restricción principal.
    let withinBudget: boolean | null = null;
    if (criteria.budgetMax !== null) {
      if (p.price === null) {
        withinBudget = null;
        missingInfo.push('La tienda no informa el precio: no podemos confirmar si está dentro de tu presupuesto.');
      } else {
        withinBudget = p.price <= criteria.budgetMax;
        if (withinBudget) reasons.push('está dentro de tu presupuesto');
        else excludedReason = `Cuesta ${formatCLP(p.price)}, más que tu presupuesto de ${formatCLP(criteria.budgetMax)}.`;
      }
    } else if (p.price === null) {
      missingInfo.push('Precio no informado por la tienda.');
    }

    // Precio relativo.
    let price = 0;
    if (p.price !== null) {
      price = maxP > minP ? 1 - (p.price - minP) / (maxP - minP) : 1;
      if (prices.length > 1 && p.price === minP && !isPriceOutlier(p.price)) reasons.push('es la opción más económica de esta búsqueda');
    }

    // Características pedidas.
    let features = 0.5;
    if (criteria.requiredFeatures.length > 0) {
      const matched = criteria.requiredFeatures.filter((f) => featureMatches(p, f));
      features = matched.length / criteria.requiredFeatures.length;
      if (matched.length) reasons.push(`cuenta con ${joinEs(matched)}`);
      const missing = criteria.requiredFeatures.filter((f) => !matched.includes(f));
      for (const m of missing) missingInfo.push(`La tienda no indica "${m}". Debes confirmar este dato en el comercio.`);
    }

    // Botones físicos: solo si hay respaldo en la ficha.
    if (criteria.preferences.physicalButtons && !hasPhysicalButtonsEvidence(p)) {
      excludedReason ??= 'No hay información suficiente en la ficha para respaldar que tenga botones físicos.';
    }

    // Despacho.
    let shipping = 0.3;
    if (p.shippingCost === 0) {
      shipping = 1;
      reasons.push('la tienda informa despacho gratis');
    } else if (p.shippingCost !== null) shipping = 0.7;
    else if (p.homeDelivery === true) shipping = 0.6;
    if (p.shippingCost === null) missingInfo.push('Costo de despacho no informado por la tienda.');
    if (criteria.preferences.homeDelivery && p.homeDelivery === true && p.shippingCost !== 0) reasons.push('tiene despacho a domicilio');

    // Facilidad de uso (solo con evidencia).
    const ease = evidencedEaseFeatures(p);
    const easeScore = Math.min(1, ease.length / 2);
    if ((criteria.preferences.easyToUse || criteria.preferences.largeText) && ease.length) {
      const shown = ease.filter((e) => !reasons.some((r) => r.includes(e)));
      if (shown.length) reasons.push(`la tienda menciona ${joinEs(shown.slice(0, 2))}`);
    }
    if (criteria.preferences.easyToUse && ease.length === 0) {
      missingInfo.push('La ficha no describe características de facilidad de uso.');
    }

    // Revisión de la ficha individual: manda sobre lo leído en la lista.
    const verification = criteria.verifications?.[p.id] ?? null;
    if (verification?.state === 'other_product' || verification?.state === 'page_missing') excludedReason ??= verification.detail;
    if (verification?.state === 'out_of_stock') excludedReason ??= 'La ficha de la tienda indica que está agotado.';
    if (verification && (verification.state === 'confirmed' || verification.state === 'price_updated')) reasons.push('su precio está confirmado en la ficha de la tienda');
    if (p.availability === 'out_of_stock') excludedReason ??= 'La tienda lo muestra sin stock.';
    const availability = p.availability === 'in_stock' ? 1 : p.availability === 'unknown' ? 0.5 : 0;

    // Precio con condición (tarjeta de la tienda): se informa, pero el presupuesto usa el precio normal.
    if (p.priceConditions.some((c) => c.requiresStoreCard && c.price !== null)) {
      missingInfo.push('El precio más bajo exige la tarjeta de la tienda. Comparamos con el precio normal.');
    }

    // Avisos: reacondicionado o usado según el propio título (se avisa, no se oculta).
    const notices: string[] = [];
    if (/\b(reacondicionad[oa]|refurbished|seminuev[oa]|usad[oa]|open ?box)\b/i.test(normalizeText(p.title))) {
      notices.push('Según la tienda, es un producto reacondicionado o usado, no nuevo. Revisa su garantía.');
    }
    if (p.availability === 'unknown') missingInfo.push('Disponibilidad no informada por la tienda.');
    // Precio anormalmente bajo: no se excluye; se pide revisar la ficha (verificación adicional).
    const outlier = isPriceOutlier(p.price);
    const pageConfirmed = verification?.state === 'confirmed' || verification?.state === 'price_updated';
    if (outlier) notices.push(pageConfirmed ? PRICE_OUTLIER_CONFIRMED_NOTICE : PRICE_OUTLIER_NOTICE);

    // ¿Es lo que la persona pidió? Accesorios, repuestos o instalación solo si los buscó.
    const kind = classifyListing(p.title, criteria.query);
    if (!kind.intended) excludedReason ??= `Parece ${PRODUCT_KIND_LABELS[kind.kind]}${kind.word ? ` (por “${kind.word}” en el nombre)` : ''}, no el producto que buscas.`;

    const need = needScore(p, criteria.query);
    const breakdown = { need, price, features, shipping, ease: easeScore, availability };
    let score = (need * w.need + price * w.price + features * w.features + shipping * w.shipping + easeScore * w.ease + availability * w.availability) / total;
    if (withinBudget === null && criteria.budgetMax !== null) score *= 0.85;

    // Las razones ligadas a lo que la persona pidió van primero.
    const wantsEase = Boolean(criteria.preferences.easyToUse || criteria.preferences.largeText || criteria.preferences.physicalButtons);
    const priority = (r: string) =>
      r.includes('presupuesto') ? 0 : r.startsWith('cuenta con') ? 1 : wantsEase && r.startsWith('la tienda menciona') ? 1 : criteria.preferences.homeDelivery && r.includes('despacho') ? 2 : 3;
    const top = [...reasons].sort((a, b) => priority(a) - priority(b)).slice(0, 2);
    const explanation = excludedReason
      ? `No la recomendamos como primera opción: ${excludedReason}`
      : top.length
        ? `Esta opción podría convenirte porque ${joinEs(top)}.`
        : 'Coincide con lo que buscas, pero la tienda entrega poca información para compararla.';

    // Lo reacondicionado no se presenta como primera opción si la persona no lo pidió.
    if (notices.some((n) => n !== PRICE_OUTLIER_NOTICE && n !== PRICE_OUTLIER_CONFIRMED_NOTICE) && !/reacondicionad|usad/.test(normalizeText(criteria.query))) score *= 0.85;
    if (outlier) score *= pageConfirmed ? 0.85 : 0.6;

    const totalCost = p.price !== null && p.shippingCost !== null ? p.price + p.shippingCost : null;
    return { product: p, score: Math.round(score * 1000) / 1000, breakdown, withinBudget, reasons, missingInfo, excludedReason, notices, totalCost, verification, explanation, kind: kind.kind, priceOutlier: outlier };
  });

  return ranked.sort((a, b) => {
    const ea = a.excludedReason ? 1 : 0;
    const eb = b.excludedReason ? 1 : 0;
    if (ea !== eb) return ea - eb;
    return b.score - a.score;
  });
}

export type SortKey = 'recommended' | 'price_asc' | 'price_desc';

/** Orden por precio: los productos sin precio siempre al final (nunca como $0). */
export function sortByPrice<T extends { price: number | null }>(items: T[], dir: 'asc' | 'desc' = 'asc'): T[] {
  return [...items].sort((a, b) => {
    if (a.price === null && b.price === null) return 0;
    if (a.price === null) return 1;
    if (b.price === null) return -1;
    return dir === 'asc' ? a.price - b.price : b.price - a.price;
  });
}

export interface ProductFilters {
  merchants?: string[];
  categories?: string[];
  priceMin?: number | null;
  priceMax?: number | null;
  features?: string[];
  includeUnknownPrice?: boolean;
}

/** Filtros locales: se aplican sobre resultados existentes sin volver a consultar Firecrawl. */
export function filterProducts(products: ProductResult[], f: ProductFilters): ProductResult[] {
  return products.filter((p) => {
    if (f.merchants?.length && !f.merchants.includes(p.merchant.id)) return false;
    if (f.categories?.length && !f.categories.includes(p.category ?? 'otros')) return false;
    if (p.price === null) {
      if ((f.priceMin != null || f.priceMax != null) && !f.includeUnknownPrice) return false;
    } else {
      if (f.priceMin != null && p.price < f.priceMin) return false;
      if (f.priceMax != null && p.price > f.priceMax) return false;
    }
    if (f.features?.length && !f.features.every((feat) => featureMatches(p, feat))) return false;
    return true;
  });
}

/** Responde "¿cuál es más económica?" con datos reales, o explica que no hay precios. */
export function cheapestOf(products: ProductResult[]): ProductResult | null {
  return sortByPrice(products.filter((p) => p.price !== null))[0] ?? null;
}
