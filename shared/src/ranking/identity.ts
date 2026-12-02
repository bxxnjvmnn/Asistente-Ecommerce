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
      && !/^(4K|8K|FULLHD|UHD)$/.test(t)
      // descarta tecnologías y normas que no identifican un modelo
      && !/^(HDR\d+\+?|DDR\d|LPDDR\d+X?|WIFI\d*|USB\d*|HDMI\d*|BT\d+(\.\d)?|ANDROID\d+|IOS\d+|DVB-?T2|ISDB-?T|A\+{1,3}|\d+HZ|\d+MP|\d+W|R\d{3,4}A?)$/.test(t)
      && !/^\d+(KG|GB|TB|L|LTS|W|CM|MM|HZ|MAH|MP|ML|CC)$/.test(t)
      && !/^(19|20)\d{2}$/.test(t),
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

/** Atributos verificables que distinguen un producto de sus variantes. */
export interface ProductIdentity {
  brand: string | null;
  /** Código de modelo normalizado (solo letras y números). */
  model: string | null;
  /** Línea + número cuando no hay código ("galaxy a57", "iphone 15 pro", "redmi note 13"). */
  family: string | null;
  sizeInches: number | null;
  storageGb: number | null;
  capacityL: number | null;
  weightKg: number | null;
  packQty: number | null;
  color: string | null;
  refurbished: boolean;
}

/** Marcas frecuentes en comercios chilenos: se buscan en el título cuando la tienda no informa la marca. */
const KNOWN_BRANDS = [
  'samsung', 'lg', 'hisense', 'tcl', 'kumara', 'caixun', 'xiaomi', 'redmi', 'motorola', 'apple', 'huawei', 'honor', 'oppo', 'vivo',
  'realme', 'nokia', 'sony', 'philips', 'panasonic', 'jvc', 'kalley', 'nex', 'philco', 'haier', 'mabe', 'whirlpool', 'fensa',
  'mademsa', 'electrolux', 'bosch', 'midea', 'thomas', 'ursus trotter', 'recco', 'oster', 'somela', 'black decker', 'ninja',
  'kitchenaid', 'imaco', 'atma', 'winia', 'daewoo', 'sindelen', 'blanik', 'teka', 'omo', 'ariel', 'drive', 'popeye', 'klaren',
  'nike', 'adidas', 'puma', 'kappa', 'umbro', 'reebok', 'skechers', 'columbia', 'lippi', 'doite',
];

const COLOR_WORDS: [RegExp, string][] = [
  [/\b(negr[oa]|black|onyx|graphite|grafito)\b/, 'negro'],
  [/\b(blanc[oa]|white)\b/, 'blanco'],
  [/\b(gris|gray|grey)\b/, 'gris'],
  [/\b(plata|platead[oa]|silver|inox|acero)\b/, 'plateado'],
  [/\b(azul|navy|blue)\b/, 'azul'],
  [/\b(celeste|light blue)\b/, 'celeste'],
  [/\b(roj[oa]|red)\b/, 'rojo'],
  [/\b(verde|green|mint)\b/, 'verde'],
  [/\b(rosad[oa]|pink|rosa)\b/, 'rosado'],
  [/\b(violeta|morad[oa]|lila|purple|lavanda)\b/, 'violeta'],
  [/\b(dorad[oa]|gold)\b/, 'dorado'],
  [/\b(titanio|titanium)\b/, 'titanio'],
  [/\b(amarill[oa]|yellow)\b/, 'amarillo'],
];

function num(v: string): number {
  return Number(v.replace(',', '.'));
}

function normBrand(b: string | null): string | null {
  if (!b) return null;
  const n = normalizeText(b).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  return n || null;
}

export function productIdentity(p: Pick<ProductResult, 'title' | 'brand' | 'model'>): ProductIdentity {
  const t = normalizeText(p.title).replace(/[”“″]/g, '"').replace(/''/g, '"');
  const brand = normBrand(p.brand) ?? KNOWN_BRANDS.find((b) => new RegExp(`\\b${b}\\b`).test(t.replace(/[^a-z0-9 ]/g, ' '))) ?? null;
  const rawModel = p.model ?? extractModel(p.title);
  const model = rawModel ? rawModel.toLowerCase().replace(/[^a-z0-9]/g, '') : null;

  const family =
    t.match(/\b(galaxy (?:[a-z]\d{1,3}|z (?:flip|fold) ?\d)(?: (?:ultra|plus|fe|edge|lite))?|iphone \d{1,2}(?: (?:pro max|pro|plus|mini|e))?|redmi (?:note )?\d{1,2}[a-z]?(?: (?:pro\+?|plus|s))?|moto [a-z]\d{1,3}(?: (?:power|play|plus|pro))?|pixel \d{1,2}[a-z]?(?: pro)?|honor (?:x|magic ?)\d{1,2}[a-z]?)\b/)?.[1] ?? null;

  const size = t.match(/\b(\d{2,3}(?:[.,]\d)?)\s?(?:"|pulgadas|pulg\.?|plg)/);
  const storages = [...t.matchAll(/\b(\d{1,4})\s?(gb|tb)\b/g)].map((m) => (m[2] === 'tb' ? Number(m[1]) * 1024 : Number(m[1])));
  const liters = t.match(/\b(\d+(?:[.,]\d+)?)\s?(?:l|lt|lts|litros?)\b/);
  const ml = t.match(/\b(\d+(?:[.,]\d+)?)\s?ml\b/);
  const kg = t.match(/\b(\d+(?:[.,]\d+)?)\s?(?:kg|kilos?)\b/);
  const pack = t.match(/\bpack (?:x ?)?(\d{1,3})\b|\b(\d{1,3}) ?(?:un\.?|unid\.?|unidades)(?:\s|$)/);
  const color = COLOR_WORDS.find(([re]) => re.test(t))?.[1] ?? null;

  return {
    brand,
    model,
    family,
    sizeInches: size ? num(size[1]) : null,
    storageGb: storages.length ? Math.max(...storages) : null,
    capacityL: liters ? num(liters[1]) : ml ? num(ml[1]) / 1000 : null,
    weightKg: kg ? num(kg[1]) : null,
    packQty: pack ? Number(pack[1] ?? pack[2]) : null,
    color,
    refurbished: /\b(reacondicionad[oa]|refurbished|seminuev[oa]|usad[oa]|open ?box)\b/.test(t),
  };
}

export interface SameProductCheck {
  match: boolean;
  /** Datos que coinciden y respaldan la agrupación ("modelo UT25KROMM", "128 GB"). */
  basis: string[];
  /** Datos que una de las tiendas no informa (no se pudieron comparar). */
  unverified: string[];
  /** Por qué no se agrupan, si no coinciden. */
  reason: string | null;
}

const ATTRS: { key: 'sizeInches' | 'storageGb' | 'capacityL' | 'weightKg' | 'packQty'; label: (v: number) => string }[] = [
  { key: 'sizeInches', label: (v) => `${v} pulgadas` },
  { key: 'storageGb', label: (v) => (v >= 1024 ? `${v / 1024} TB` : `${v} GB`) },
  { key: 'capacityL', label: (v) => `${v} litros` },
  { key: 'weightKg', label: (v) => `${v} kg` },
  { key: 'packQty', label: (v) => `${v} unidades` },
];

/**
 * ¿Es el mismo producto? Conservador: solo con identificadores verificables
 * (código de modelo, o línea + capacidad) y sin ninguna diferencia de variante.
 * Un nombre parecido NO basta.
 */
export function sameProduct(a: ProductIdentity, b: ProductIdentity): SameProductCheck {
  const no = (reason: string): SameProductCheck => ({ match: false, basis: [], unverified: [], reason });
  const basis: string[] = [];
  const unverified: string[] = [];

  if (a.refurbished !== b.refurbished) return no('Uno es reacondicionado y el otro no.');
  if (a.brand && b.brand && a.brand !== b.brand && !a.brand.includes(b.brand) && !b.brand.includes(a.brand)) return no('Marcas distintas.');

  for (const { key, label } of ATTRS) {
    const va = a[key];
    const vb = b[key];
    if (va !== null && vb !== null && Math.abs(va - vb) > 0.051) return no(`Variante distinta: ${label(va)} y ${label(vb)}.`);
  }
  if (a.color && b.color && a.color !== b.color) return no(`Color distinto: ${a.color} y ${b.color}.`);

  let identified = false;
  if (a.model && b.model) {
    if (a.model === b.model) {
      identified = true;
      basis.push(`modelo ${a.model.toUpperCase()}`);
    } else {
      const [short, long] = a.model.length <= b.model.length ? [a.model, b.model] : [b.model, a.model];
      // "U8000H" dentro de "UN50U8000HGXZS": solo si además coincide el tamaño informado por ambas.
      const sizeOk = a.sizeInches !== null && a.sizeInches === b.sizeInches;
      if (short.length >= 5 && long.includes(short) && sizeOk) {
        identified = true;
        basis.push(`modelo ${short.toUpperCase()}`);
      } else return no('Códigos de modelo distintos.');
    }
    if (!a.brand || !b.brand) {
      // Sin marca en una de las tiendas: solo un código largo es suficientemente único.
      if (Math.min(a.model.length, b.model.length) < 6) return no('Falta la marca y el código es corto.');
      unverified.push('marca');
    } else basis.unshift(`marca ${a.brand}`);
  } else if (a.family && b.family && a.family === b.family && a.brand && b.brand) {
    // Sin código: la línea del producto solo basta si coincide la capacidad que define la variante.
    if (a.storageGb === null || b.storageGb === null) return no('No se puede comparar la capacidad.');
    identified = true;
    basis.push(`marca ${a.brand}`, a.family, `${a.storageGb} GB`);
  } else return no('No hay un código de modelo común.');

  if (!identified) return no('No hay identificadores suficientes.');
  for (const { key, label } of ATTRS) {
    const va = a[key];
    const vb = b[key];
    if (va !== null && vb !== null && !basis.some((x) => x === label(va))) basis.push(label(va));
    else if ((va === null) !== (vb === null) && key !== 'packQty') unverified.push(key === 'sizeInches' ? 'tamaño' : key === 'storageGb' ? 'almacenamiento' : key === 'capacityL' ? 'capacidad' : 'peso');
  }
  if ((a.color === null) !== (b.color === null)) unverified.push('color');
  return { match: true, basis, unverified, reason: null };
}

export interface ProductGroup {
  key: string;
  title: string;
  offers: ProductResult[];
  minPrice: number | null;
  maxPrice: number | null;
  merchantCount: number;
  /** Datos verificables que respaldan que es el mismo producto. */
  basis: string[];
  /** Datos que alguna tienda no informa: conviene confirmarlos en la ficha. */
  unverified: string[];
}

/**
 * Agrupa ofertas del mismo producto en distintos comercios. Un producto entra a un grupo
 * solo si coincide con TODAS las ofertas del grupo (así una variante no se cuela por transitividad).
 */
export function groupSameProduct(products: ProductResult[]): ProductGroup[] {
  const clusters: { ids: ProductIdentity[]; offers: ProductResult[]; basis: Set<string>; unverified: Set<string> }[] = [];
  for (const p of products) {
    const id = productIdentity(p);
    let placed = false;
    for (const c of clusters) {
      const checks = c.ids.map((other) => sameProduct(id, other));
      if (checks.every((x) => x.match)) {
        c.ids.push(id);
        c.offers.push(p);
        for (const x of checks) {
          x.basis.forEach((b) => c.basis.add(b));
          x.unverified.forEach((u) => c.unverified.add(u));
        }
        placed = true;
        break;
      }
    }
    if (!placed) clusters.push({ ids: [id], offers: [p], basis: new Set(), unverified: new Set() });
  }
  return clusters.map((c) => {
    const prices = c.offers.map((o) => o.price).filter((v): v is number => v !== null);
    const sorted = [...c.offers].sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
    return {
      key: sorted[0].canonicalKey || sorted[0].id,
      title: sorted[0].title,
      offers: sorted,
      minPrice: prices.length ? Math.min(...prices) : null,
      maxPrice: prices.length ? Math.max(...prices) : null,
      merchantCount: new Set(c.offers.map((o) => o.merchant.id)).size,
      basis: [...c.basis],
      unverified: [...c.unverified],
    };
  });
}

/** Grupo al que pertenece un producto (o null si ninguna otra tienda ofrece el mismo). */
export function groupFor(products: ProductResult[], id: string): ProductGroup | null {
  const g = groupSameProduct(products).find((x) => x.offers.some((o) => o.id === id));
  return g && g.offers.length > 1 ? g : null;
}
