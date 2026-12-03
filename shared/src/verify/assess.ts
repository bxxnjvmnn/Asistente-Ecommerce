import { formatCLP } from '../format';
import { productIdentity, sameProduct } from '../ranking/identity';
import type { PriceCheckResponse } from '../schemas/priceCheck';
import type { ProductResult } from '../schemas/product';
import { normalizeText } from '../text';

/**
 * Evaluación de la ficha individual de un producto frente a lo que PAUSA leyó en la lista.
 *
 * Se usa para las tres primeras recomendaciones (verificación automática) y para la
 * confirmación manual. Nunca completa datos: lo que la ficha no publica queda "sin confirmar".
 */
export type CheckOutcome = 'ok' | 'different' | 'unknown' | 'not_applicable';

export type VerificationState =
  /** La ficha publica el mismo producto y el mismo precio. */
  | 'confirmed'
  /** La ficha publica otro precio (único): pasa a ser el precio del producto. */
  | 'price_updated'
  /** La ficha indica que está agotado: no se recomienda. */
  | 'out_of_stock'
  /** La ficha muestra otro producto o variante: no se recomienda. */
  | 'other_product'
  /** La tienda responde que la ficha no existe: no se recomienda. */
  | 'page_missing'
  /** No se pudo comprobar (la tienda no publica datos legibles, pide sesión o no respondió). */
  | 'pending';

export interface ProductVerification {
  state: VerificationState;
  /** Texto breve para la tarjeta. */
  label: string;
  /** Explicación en lenguaje sencillo (también para leer en voz alta). */
  detail: string;
  checkedAt: string;
  checks: {
    name: CheckOutcome;
    model: CheckOutcome;
    variant: CheckOutcome;
    price: CheckOutcome;
    conditionalPrice: CheckOutcome;
    availability: CheckOutcome;
    seller: CheckOutcome;
    link: CheckOutcome;
  };
  /** Precio de la ficha cuando es único y distinto (ya aplicado al producto). */
  pagePrice: number | null;
}

export const CHECK_LABELS: Record<keyof ProductVerification['checks'], string> = {
  name: 'Nombre',
  model: 'Modelo',
  variant: 'Variante',
  price: 'Precio normal',
  conditionalPrice: 'Precio con condición',
  availability: 'Disponibilidad',
  seller: 'Vendedor',
  link: 'Enlace original',
};

const CONFLICT = /^(Uno es reacondicionado|Marcas distintas|Variante distinta|Color distinto)/;

/**
 * ¿La ficha contradice la identidad del producto de la lista? Mismo enlace, pero la tienda pudo
 * redirigir a otra variante o la lista tener otro título. Solo se marca con un dato en conflicto.
 */
/**
 * Modelo publicado por la ficha. Algunas tiendas ponen su SKU interno en "model" (Hites: "963487001"):
 * un código solo numérico no es un modelo del fabricante y no se compara.
 */
function pageModelOf(check: Pick<PriceCheckResponse, 'pageModel'>): string | null {
  const m = check.pageModel?.trim() ?? null;
  return m && !/^\d+$/.test(m.replace(/[\s-]/g, '')) ? m : null;
}

export function pageIdentityConflict(listing: Pick<ProductResult, 'title' | 'brand' | 'model'>, check: Pick<PriceCheckResponse, 'pageTitle' | 'pageModel' | 'pageBrand'>): string | null {
  if (!check.pageTitle) return null;
  const a = productIdentity(listing);
  const b = productIdentity({ title: check.pageTitle, brand: check.pageBrand, model: pageModelOf(check) });
  // El código de la lista aparece tal cual en el título de la ficha: es el mismo modelo.
  const pageText = normalizeText(check.pageTitle).replace(/[^a-z0-9]/g, '');
  const modelInTitle = Boolean(a.model && a.model.length >= 4 && pageText.includes(a.model));
  const r = sameProduct(a, b);
  if (r.match) return null;
  if (r.reason && CONFLICT.test(r.reason)) return r.reason;
  if (r.reason === 'Códigos de modelo distintos.' && !modelInTitle && a.model && b.model && !a.model.includes(b.model) && !b.model.includes(a.model)) {
    return `Modelo distinto: ${a.model.toUpperCase()} en la lista y ${b.model.toUpperCase()} en la ficha.`;
  }
  return null;
}

function sameSeller(a: string, b: string): boolean {
  const x = normalizeText(a).replace(/[^a-z0-9]/g, '');
  const y = normalizeText(b).replace(/[^a-z0-9]/g, '');
  return Boolean(x && y && (x.includes(y) || y.includes(x)));
}

/** `listing` = el producto tal como lo mostró PAUSA ANTES de aplicar la confirmación. */
export function assessPriceCheck(listing: ProductResult, check: PriceCheckResponse): ProductVerification {
  const read = check.status === 'match' || check.status === 'different';
  const conflict = pageIdentityConflict(listing, check);
  const listingIdent = productIdentity(listing);
  const pageIdent = check.pageTitle ? productIdentity({ title: check.pageTitle, brand: check.pageBrand, model: pageModelOf(check) }) : null;

  const card = listing.priceConditions.find((c) => c.requiresStoreCard && c.price !== null);
  const checks: ProductVerification['checks'] = {
    name: !check.pageTitle ? 'unknown' : conflict ? 'different' : 'ok',
    model: !pageIdent?.model || !listingIdent.model ? 'unknown' : conflict?.startsWith('Modelo') ? 'different' : 'ok',
    variant: !pageIdent ? 'unknown' : conflict && /Variante|Color|reacondicionado/.test(conflict) ? 'different' : 'ok',
    price: check.status === 'match' ? 'ok' : check.status === 'different' ? 'different' : 'unknown',
    conditionalPrice: !card ? 'not_applicable' : check.pagePrices.includes(card.price!) ? 'ok' : 'unknown',
    availability: check.availability === 'in_stock' ? 'ok' : check.availability === 'out_of_stock' ? 'different' : 'unknown',
    seller: !check.pageSeller || !listing.seller.name ? 'unknown' : sameSeller(check.pageSeller, listing.seller.name) ? 'ok' : 'different',
    link: !check.pageFound ? 'different' : check.status === 'unavailable' ? 'unknown' : 'ok',
  };
  const base = { checkedAt: check.checkedAt, checks, pagePrice: check.status === 'different' ? check.pagePrice : null };

  if (!check.pageFound) {
    return { ...base, state: 'page_missing', label: 'La ficha ya no existe', detail: 'La tienda indica que la página de este producto no existe. No lo recomendamos.' };
  }
  if (conflict) {
    return { ...base, state: 'other_product', label: 'La ficha muestra otro producto', detail: `La ficha de la tienda no coincide con este resultado. ${conflict} No lo recomendamos hasta revisarlo.` };
  }
  if (check.availability === 'out_of_stock') {
    return { ...base, state: 'out_of_stock', label: 'Agotado según la ficha', detail: 'La ficha de la tienda indica que está agotado. No lo recomendamos.' };
  }
  if (check.status === 'match') {
    const cardText = checks.conditionalPrice === 'unknown' ? ' El precio con tarjeta no aparece en la ficha: confírmalo en la tienda.' : '';
    return { ...base, state: 'confirmed', label: 'Precio confirmado en la ficha', detail: `Revisé la ficha de la tienda: el precio ${formatCLP(listing.price)} coincide.${cardText}` };
  }
  if (check.status === 'different' && check.pagePrice !== null) {
    return {
      ...base,
      state: 'price_updated',
      label: 'Precio actualizado desde la ficha',
      detail: `La lista de la tienda mostraba ${listing.price !== null ? formatCLP(listing.price) : 'otro precio'}, pero la ficha dice ${formatCLP(check.pagePrice)}. Uso el precio de la ficha.`,
    };
  }
  return {
    ...base,
    state: 'pending',
    label: 'Pendiente de confirmación',
    detail: read
      ? 'La ficha muestra varios precios y no puedo saber cuál aplica. Confirma el precio en la tienda.'
      : check.status === 'unavailable'
        ? 'No pude abrir la ficha de la tienda. Confirma el precio y el stock en la tienda antes de pagar.'
        : 'La ficha no publica datos que PAUSA pueda leer. Confirma el precio en la tienda antes de pagar.',
  };
}
