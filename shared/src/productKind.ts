import { sameTerm, tokenize } from './text';

/**
 * ¿Qué es cada ítem respecto de lo que la persona pidió? Reglas deterministas sobre el título de la tienda.
 *
 * Casos reales (2026-12-03): al buscar "televisor", Easy devolvió "Rack TV…", "STREAMING TV ROKU…",
 * "Panel TV 55"…" y "XGIMI … Proyector … con Google TV"; al buscar "lavadora", Sodimac devolvió
 * "Llave al Muro Lavadora", "Limpia lavadoras" e "Instalación de Lavadoras".
 *
 * Depende de la INTENCIÓN: si la persona busca un repuesto ("repuesto lavadora", "filtro lavadora"),
 * un soporte ("soporte tv") o una instalación, esos ítems sí corresponden.
 * Las variantes (color, tamaño, capacidad) son el producto principal; se agrupan en otra parte.
 */
export type ProductKind = 'main' | 'accessory' | 'spare_part' | 'installation' | 'complementary' | 'refurbished';

export const PRODUCT_KIND_LABELS: Record<ProductKind, string> = {
  main: 'el producto buscado',
  accessory: 'un accesorio',
  spare_part: 'un repuesto',
  installation: 'un servicio de instalación',
  complementary: 'un producto complementario',
  refurbished: 'un producto reacondicionado o usado',
};

/** Palabras que, ANTES del producto buscado, indican otra cosa ("Rack TV"; no "Smart TV 55'' + Control"). */
const BEFORE_PRODUCT: Record<'accessory' | 'spare_part' | 'installation' | 'complementary', string[]> = {
  accessory: ['rack', 'soporte', 'mueble', 'repisa', 'base', 'control', 'cable', 'funda', 'carcasa', 'protector', 'mica', 'lamina', 'antena', 'cargador', 'adaptador', 'cubierta', 'organizador', 'estante', 'bolso', 'estuche', 'cubre', 'pedestal', 'bandeja', 'panel'],
  spare_part: ['repuesto', 'filtro', 'manguera', 'llave', 'tapa', 'kit', 'extension', 'correa', 'motor', 'bomba', 'placa', 'empaquetadura', 'resistencia'],
  installation: ['instalacion', 'servicio', 'arriendo', 'mantencion', 'armado'],
  complementary: ['limpia', 'limpiador', 'decodificador', 'chromecast', 'detergente', 'suavizante'],
};
/** Otro producto aunque mencione el buscado en cualquier posición ("Envisual TV Retroiluminación T2"). */
const ANYWHERE: Record<'complementary', string[]> = {
  complementary: ['retroiluminacion', 'proyector', 'stick', 'streaming'],
};
const REFURBISHED = /\b(reacondicionad[oa]s?|refurbished|seminuev[oa]s?|usad[oa]s?|open ?box)\b/i;

type Kind = keyof typeof BEFORE_PRODUCT;
const KINDS = Object.keys(BEFORE_PRODUCT) as Kind[];
const tok = (w: string) => tokenize(w)[0];
const BEFORE = Object.fromEntries(KINDS.map((k) => [k, new Set(BEFORE_PRODUCT[k].map(tok))])) as Record<Kind, Set<string>>;
const ANY = new Set(ANYWHERE.complementary.map(tok));

/** Tipos de ítem que la persona pidió explícitamente en su búsqueda. */
export function intendedKinds(query: string): Set<ProductKind> {
  const q = tokenize(query);
  const out = new Set<ProductKind>(['main']);
  for (const k of KINDS) if (q.some((x) => BEFORE[k].has(x))) out.add(k);
  if (q.some((x) => ANY.has(x))) out.add('complementary');
  if (REFURBISHED.test(query.normalize('NFD').replace(/[̀-ͯ]/g, ''))) out.add('refurbished');
  return out;
}

export interface KindResult {
  kind: ProductKind;
  /** Palabra del título que lo indica (para explicarlo). */
  word: string | null;
  /** true si la persona lo pidió (o es el producto principal). */
  intended: boolean;
}

export function classifyListing(title: string, query: string): KindResult {
  const q = tokenize(query);
  const intent = intendedKinds(query);
  const words = tokenize(title);
  const firstProduct = q.length ? words.findIndex((w) => q.some((x) => sameTerm(x, w))) : -1;
  const before = firstProduct > 0 ? words.slice(0, firstProduct) : [];
  for (const k of KINDS) {
    const w = before.find((x) => BEFORE[k].has(x));
    if (w) return { kind: k, word: w, intended: intent.has(k) };
  }
  const any = words.find((x) => ANY.has(x));
  if (any) return { kind: 'complementary', word: any, intended: intent.has('complementary') };
  if (REFURBISHED.test(title.normalize('NFD').replace(/[̀-ͯ]/g, ''))) return { kind: 'refurbished', word: null, intended: true };
  return { kind: 'main', word: null, intended: true };
}
