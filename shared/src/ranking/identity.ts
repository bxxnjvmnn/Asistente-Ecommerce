import type { ProductResult } from '../schemas/product';
import { normalizeText } from '../text';

/**
 * Intenta extraer un código de modelo desde el título: tokens alfanuméricos
 * que mezclan letras y dígitos (ej. "WA13T5260BY", "F4WV3008S6W").
 * Devuelve null si no hay un candidato claro: preferimos no agrupar a agrupar mal.
 */
export function extractModel(title: string): string | null {
  const tokens = title.toUpperCase().split(/[\s,()/|]+/);
  const candidates = tokens.filter(
    (t) => t.length >= 5 && t.length <= 20 && /[A-Z]/.test(t) && /\d/.test(t) && /^[A-Z0-9-]+$/.test(t)
      // descarta medidas como "55PULGADAS", "9KG", "128GB"
      && !/^\d+(KG|GB|TB|L|LTS|W|CM|MM|PULGADAS|HZ|MAH)$/.test(t)
      && !/^(4K|8K|FULLHD|UHD)$/.test(t),
  );
  return candidates.sort((a, b) => b.length - a.length)[0] ?? null;
}

/** Clave para agrupar el mismo producto en distintos comercios. Conservadora a propósito. */
export function canonicalKey(input: { brand: string | null; model: string | null; title: string }): string {
  const brand = input.brand ? normalizeText(input.brand).replace(/[^a-z0-9]/g, '') : '';
  if (input.model) {
    const model = input.model.toLowerCase().replace(/[^a-z0-9]/g, '');
    return `m:${brand}:${model}`;
  }
  const title = normalizeText(input.title).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  return `t:${title}`;
}

export function normalizeUrlForDedupe(url: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return `${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/$/, '')}`.toLowerCase();
  } catch {
    return null;
  }
}

/** Elimina duplicados: misma URL normalizada, o mismo comercio + misma clave canónica. */
export function dedupeProducts(products: ProductResult[]): ProductResult[] {
  const seenUrl = new Set<string>();
  const seenKey = new Set<string>();
  const out: ProductResult[] = [];
  for (const p of products) {
    const urlKey = normalizeUrlForDedupe(p.productUrl);
    const mk = `${p.merchant.id}|${p.canonicalKey}`;
    if ((urlKey && seenUrl.has(urlKey)) || seenKey.has(mk)) continue;
    if (urlKey) seenUrl.add(urlKey);
    seenKey.add(mk);
    out.push(p);
  }
  return out;
}

export interface ProductGroup {
  key: string;
  title: string;
  offers: ProductResult[];
  minPrice: number | null;
  maxPrice: number | null;
  merchantCount: number;
}

/**
 * Agrupa ofertas del mismo producto en distintos comercios.
 * Solo agrupa si coinciden marca+modelo, o el título normalizado exacto.
 */
export function groupSameProduct(products: ProductResult[]): ProductGroup[] {
  const map = new Map<string, ProductResult[]>();
  for (const p of products) {
    const arr = map.get(p.canonicalKey) ?? [];
    arr.push(p);
    map.set(p.canonicalKey, arr);
  }
  return Array.from(map.entries()).map(([key, offers]) => {
    const prices = offers.map((o) => o.price).filter((v): v is number => v !== null);
    const sorted = [...offers].sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
    return {
      key,
      title: sorted[0].title,
      offers: sorted,
      minPrice: prices.length ? Math.min(...prices) : null,
      maxPrice: prices.length ? Math.max(...prices) : null,
      merchantCount: new Set(offers.map((o) => o.merchant.id)).size,
    };
  });
}
