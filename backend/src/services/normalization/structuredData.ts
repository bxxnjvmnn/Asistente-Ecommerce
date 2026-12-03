import { parseClp } from './normalizeProduct';

/**
 * Datos estructurados schema.org (JSON-LD) que la propia tienda publica en la ficha.
 * Se leen en el servidor y el HTML se descarta. El contenido externo no es confiable:
 * solo se aceptan números y textos cortos, nunca instrucciones.
 */
export interface StructuredProduct {
  name: string | null;
  model: string | null;
  brand: string | null;
  /** Vendedor informado en la oferta (marketplaces). */
  seller: string | null;
  prices: number[];
  availability: 'in_stock' | 'out_of_stock' | 'unknown';
}

const MAX_BLOCKS = 20;
const MAX_BLOCK_CHARS = 200_000;

function* walk(o: unknown, depth = 0): Generator<Record<string, unknown>> {
  if (depth > 8 || o === null || typeof o !== 'object') return;
  if (Array.isArray(o)) {
    for (const v of o.slice(0, 50)) yield* walk(v, depth + 1);
    return;
  }
  const rec = o as Record<string, unknown>;
  yield rec;
  for (const v of Object.values(rec)) yield* walk(v, depth + 1);
}

function isType(o: Record<string, unknown>, t: string): boolean {
  const v = o['@type'];
  return v === t || (Array.isArray(v) && v.includes(t));
}

function toPrice(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v > 0 && v < 100_000_000 ? Math.round(v) : null;
  if (typeof v === 'string') {
    const clean = v.trim();
    // "335990" o "335990.00" (formato schema.org) o "$335.990"
    if (/^\d+(\.\d{1,2})?$/.test(clean)) return toPrice(Number(clean));
    return parseClp(clean.replace(/[^\d.]/g, ''));
  }
  return null;
}

function short(v: unknown, max = 200): string | null {
  return typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null;
}

export function extractStructuredProduct(html: string): StructuredProduct | null {
  const blocks = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].slice(0, MAX_BLOCKS);
  for (const b of blocks) {
    const raw = b[1].trim();
    if (!raw || raw.length > MAX_BLOCK_CHARS) continue;
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      continue;
    }
    for (const o of walk(json)) {
      if (!isType(o, 'Product')) continue;
      const prices = new Set<number>();
      let availability: StructuredProduct['availability'] = 'unknown';
      let seller: string | null = null;
      for (const off of walk(o.offers)) {
        if (!seller && off.seller && typeof off.seller === 'object') seller = short((off.seller as Record<string, unknown>).name, 120);
        const currency = short(off.priceCurrency, 8);
        if (currency && currency.toUpperCase() !== 'CLP') continue;
        for (const k of ['price', 'lowPrice'] as const) {
          const p = toPrice(off[k]);
          if (p !== null) prices.add(p);
        }
        const av = short(off.availability, 120) ?? '';
        if (/OutOfStock|SoldOut|Discontinued/i.test(av)) availability = 'out_of_stock';
        else if (/InStock|LimitedAvailability|OnlineOnly/i.test(av) && availability === 'unknown') availability = 'in_stock';
      }
      return {
        name: short(o.name),
        model: short(o.model, 80) ?? short(o.mpn, 80),
        brand: o.brand && typeof o.brand === 'object' ? short((o.brand as Record<string, unknown>).name, 80) : short(o.brand, 80),
        seller,
        prices: [...prices].slice(0, 10),
        availability,
      };
    }
  }
  return null;
}
