import { formatCLP } from '../format';
import type { ProductResult } from '../schemas/product';
import type { RankedProduct } from './recommend';
import { evidencedEaseFeatures } from './recommend';

/**
 * Explicaciones en lenguaje sencillo construidas SOLO con datos de las tiendas.
 * Las usa el motor de reglas y el asistente de voz: así ninguno de los dos inventa diferencias.
 */

function opt(i: number): string {
  return `la opción ${i + 1}`;
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function list(idx: number[]): string {
  const names = idx.map(opt);
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
}

/** Diferencias entre las alternativas visibles (por defecto, las 3 primeras). */
export function explainDifferences(items: RankedProduct[], max = 3): string {
  const shown = items.slice(0, max);
  if (shown.length === 0) return 'Todavía no hay alternativas para comparar.';
  if (shown.length === 1) return `Solo hay una alternativa: ${shown[0].product.title}, ${formatCLP(shown[0].product.price)} en ${shown[0].product.merchant.name}.`;
  const sentences: string[] = [];
  const ps = shown.map((r) => r.product);

  // Precio
  const priced = ps.map((p, i) => ({ p, i })).filter((x) => x.p.price !== null);
  if (priced.length >= 2) {
    const sorted = [...priced].sort((a, b) => a.p.price! - b.p.price!);
    const cheap = sorted[0];
    const dear = sorted[sorted.length - 1];
    if (cheap.p.price === dear.p.price) sentences.push(`Todas cuestan lo mismo: ${formatCLP(cheap.p.price)}.`);
    else sentences.push(`${cap(opt(cheap.i))} es la más económica: ${formatCLP(cheap.p.price)}, ${formatCLP(dear.p.price! - cheap.p.price!)} menos que ${opt(dear.i)}.`);
  }
  const noPrice = ps.map((p, i) => (p.price === null ? i : -1)).filter((i) => i >= 0);
  if (noPrice.length) sentences.push(`${cap(list(noPrice))} no ${noPrice.length > 1 ? 'informan' : 'informa'} su precio.`);

  // Precio con tarjeta
  const card = ps.map((p, i) => (p.priceConditions.some((c) => c.requiresStoreCard && c.price !== null) ? i : -1)).filter((i) => i >= 0);
  if (card.length) sentences.push(`${cap(list(card))} ${card.length > 1 ? 'muestran' : 'muestra'} un precio más bajo que suele exigir la tarjeta de la tienda.`);

  // Despacho
  const free = ps.map((p, i) => (p.shippingCost === 0 ? i : -1)).filter((i) => i >= 0);
  const unknownShip = ps.map((p, i) => (p.shippingCost === null ? i : -1)).filter((i) => i >= 0);
  if (free.length) sentences.push(`${cap(list(free))} ${free.length > 1 ? 'informan' : 'informa'} despacho gratis.`);
  if (unknownShip.length === ps.length) sentences.push('Ninguna tienda informa el costo de despacho: lo verás al ingresar tu dirección.');
  else if (unknownShip.length) sentences.push(`${cap(list(unknownShip))} no ${unknownShip.length > 1 ? 'informan' : 'informa'} el despacho.`);

  // Facilidad de uso (solo con evidencia)
  const ease = ps.map((p, i) => ({ i, f: evidencedEaseFeatures(p) })).filter((x) => x.f.length);
  for (const e of ease) sentences.push(`Según su tienda, ${opt(e.i)} tiene ${e.f.slice(0, 2).join(' y ')}.`);
  if (!ease.length) sentences.push('Ninguna tienda describe características de facilidad de uso.');

  // Presupuesto y disponibilidad
  const over = shown.map((r, i) => (r.withinBudget === false ? i : -1)).filter((i) => i >= 0);
  if (over.length) sentences.push(`${cap(list(over))} ${over.length > 1 ? 'superan' : 'supera'} tu presupuesto.`);
  const out = ps.map((p, i) => (p.availability === 'out_of_stock' ? i : -1)).filter((i) => i >= 0);
  if (out.length) sentences.push(`${cap(list(out))} ${out.length > 1 ? 'aparecen' : 'aparece'} sin stock.`);
  if (ps.every((p) => p.availability === 'unknown')) sentences.push('Las tiendas no informan la disponibilidad: confírmala antes de pagar.');

  // Tiendas
  const stores = new Set(ps.map((p) => p.merchant.name));
  if (stores.size > 1) sentences.push(`Se venden en ${[...stores].join(', ')}.`);
  return sentences.join(' ');
}

/** Ficha de un producto para leer en voz alta: lo desconocido se dice explícitamente. */
export function describeProductPlain(p: ProductResult): string {
  const parts = [
    `${p.title}${p.brand ? `, marca ${p.brand}` : ''}.`,
    p.price !== null ? `Cuesta ${formatCLP(p.price)} en ${p.merchant.name}.` : `${p.merchant.name} no informa el precio.`,
  ];
  const card = p.priceConditions.find((c) => c.requiresStoreCard && c.price !== null);
  if (card) parts.push(`Con condición (suele exigir la tarjeta de la tienda): ${formatCLP(card.price)}.`);
  parts.push(p.shippingCost === 0 ? 'Despacho gratis según la tienda.' : p.shippingCost !== null ? `Despacho: ${formatCLP(p.shippingCost)}.` : 'El despacho no está informado.');
  parts.push(p.availability === 'in_stock' ? 'Hay stock según la tienda.' : p.availability === 'out_of_stock' ? 'Aparece sin stock.' : 'La disponibilidad no está informada.');
  if (p.sourceType === 'demo') parts.push('Es un producto ficticio de demostración.');
  return parts.join(' ');
}
