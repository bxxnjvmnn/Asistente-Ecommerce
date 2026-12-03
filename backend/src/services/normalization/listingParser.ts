import { normalizeText, registrableDomain, sameTerm, tokenize, type PriceCondition } from '@pausa/shared';
import { toPlainText } from '../../security/sanitize';
import { safeUrlOrNull } from '../../security/urlSafety';
import { parseClp } from './normalizeProduct';
import { PRODUCT_PATH, priceRegex } from './patterns';

/**
 * Lector determinista de páginas de categoría o de resultados de una tienda.
 *
 * Firecrawl Search suele devolver listados ("Hervidores | Paris.cl") en vez de fichas. Esos
 * listados contienen tarjetas de producto con nombre, enlace a la ficha y precio. Este módulo
 * extrae cada tarjeta SOLO con texto que aparece literalmente en la página:
 *  - No hay modelos de IA: nada puede "completar" un precio o un nombre.
 *  - Si una tarjeta no tiene título o precio legible, se descarta.
 *  - Precios sin etiqueta: con 3 o más valores, el más bajo suele ser el precio exclusivo con la
 *    tarjeta de la tienda (Falabella, Paris). Se guarda como condición, nunca como precio principal.
 */

export interface ListingItem {
  title: string;
  brand: string | null;
  url: string;
  price: number;
  originalPrice: number | null;
  conditions: PriceCondition[];
  imageUrl: string | null;
  sellerName: string | null;
  sponsored: boolean;
}

/** Rutas típicas de fichas de producto (compartido con el filtro de resultados). */
export { PRODUCT_PATH };

const PRICE_RE = priceRegex();
const HAS_PRICE = /\$\s?\d/;
/** Destino de un enlace markdown; admite un nivel de paréntesis dentro de la URL ("quality(75)"). */
const DEST = String.raw`\((?:[^()\s]|\([^()\s]*\))*\)`;
const IMAGE_RE = new RegExp(String.raw`!\[([^\]]*)\]` + DEST, 'g');
const LINK_RE = new RegExp(String.raw`\[([^\]]*)\]` + DEST, 'g');
const FIRST_IMAGE_RE = new RegExp(String.raw`!\[([^\]]{2,200})\]\(((?:[^()\s]|\([^()\s]*\))+)\)`);
const ORIGINAL_LABEL = /(costaba|normal|antes|precio original|precio lista|precio referencia)\s*:?\s*$/i;
const CARD_LABEL = /(tarjeta|\bcmr\b|cencosud|exclusiv|con tc\b|precio ripley)/i;
const SKIP_PRICE_LINE = /(despacho|env[ií]o|cuota|mensual|sobre \$|desde \$|hasta \$|menos de \$|m[aá]s de \$|entre \$|por compras|ahorra|puedes (llevar|agregar)|adicional|precio (por|x) (kilo|kg|litro|lt|unidad|un|metro)|valor (por|x) (kilo|kg|litro|lt|unidad))/i;
/** Rangos de los filtros de precio de la tienda ("$1.000 - $5.000"): no son el precio de un producto. */
const PRICE_RANGE = /\$\s?[\d.]+\s*(-|–|a)\s*\$\s?[\d.]+/i;
/** Etiqueta sola en la línea anterior al precio ("Normal" ↵ "$299.990"). */
const ORIGINAL_ALONE = /^(costaba|normal|antes|precio normal|precio original|precio lista|precio referencia)\s*:?$/i;
const MAIN_ALONE = /^(internet|oferta|precio internet|precio oferta|ahora|precio)\s*:?$/i;
const NOT_TITLE = /^(vista previa|agregar al carr?o|añadir al carr?o|patrocinado|nuevo|rebaja|black friday|cyber|oferta|env[ií]o|retir[ao]|llega|plus|agotado|revisar productos similares|the new black|ver m[aá]s|\+)\b/i;
const GENERIC_ALT = /^(imagen( de)? producto|image|product|foto|\s*)$/i;
const LOGIN_WALL = /(ingresa a tu cuenta|inicia sesi[oó]n para continuar|para continuar, ingresa|iniciar sesi[oó]n para ver)/i;

export function looksLikeLoginWall(md: string): boolean {
  return md.length < 4000 && LOGIN_WALL.test(md);
}

function isProductUrl(url: URL, pageDomain: string): boolean {
  if (registrableDomain(url.hostname.toLowerCase()) !== pageDomain) return false;
  return PRODUCT_PATH.some((re) => re.test(url.pathname));
}

/** Índice del "[" que abre el enlace cuyo "]" está en closeIdx (respeta imágenes anidadas). */
function findLinkOpen(md: string, closeIdx: number): number {
  let depth = 0;
  const min = Math.max(0, closeIdx - 8000);
  for (let j = closeIdx; j >= min; j--) {
    const ch = md[j];
    if (ch === ']') depth++;
    else if (ch === '[') {
      depth--;
      if (depth === 0) return j;
    }
  }
  return -1;
}

function cleanLines(text: string): string[] {
  return text
    .replace(IMAGE_RE, '\n')
    .replace(LINK_RE, '$1')
    .replace(/\\\\?\s*$/gm, '')
    .split('\n')
    .map((l) => l.replace(/\*\*/g, '').replace(/^\s*(\d+\.|[-*•])\s+/, '').trim())
    .filter(Boolean);
}

/**
 * "NinjaHervidor con…" → marca "Ninja" + "Hervidor con…" (algunas tarjetas pegan la marca al nombre).
 * Solo se separa si la dirección de la ficha confirma que el nombre empieza ahí
 * (así "Hervidor KitchenAid" no se parte en "Kitchen" + "Aid").
 */
export function splitGluedBrand(line: string, productUrl: string | null = null): { brand: string | null; title: string } {
  let slugFirst: string | null = null;
  if (productUrl) {
    try {
      const segs = new URL(productUrl).pathname.split('/').filter(Boolean);
      const slug = segs.find((x) => /[a-z]{3,}-[a-z0-9]/i.test(x)) ?? null;
      slugFirst = slug ? normalizeText(slug.split('-')[0]) : null;
    } catch {
      slugFirst = null;
    }
  }
  for (let k = 2; k < Math.min(line.length - 2, 32); k++) {
    const prev = line[k - 1];
    if (!/[A-Za-z0-9]/.test(prev)) continue;
    if (!/[A-ZÁÉÍÓÚÑ]/.test(line[k]) || !/^[a-záéíóúñ]{2}/.test(line.slice(k + 1, k + 3))) continue;
    const brand = line.slice(0, k).trim();
    const title = line.slice(k);
    const lowerPrev = /[a-z0-9]/.test(prev);
    const allCaps = brand === brand.toUpperCase();
    if (!lowerPrev && !allCaps) continue;
    if (!slugFirst || !normalizeText(title).startsWith(slugFirst)) return { brand: null, title: line };
    return { brand, title };
  }
  // Marca pegada a una palabra en mayúsculas ("SamsungLED Smart TV", "TCLQLED Smart TV"):
  // solo con la confirmación de la dirección ("/led-smart-tv-…", "/qled-smart-tv-…").
  if (slugFirst && slugFirst.length >= 3) {
    const firstWord = line.split(/\s/)[0];
    const k = normalizeText(firstWord).indexOf(slugFirst);
    if (k >= 2 && k <= 20 && normalizeText(firstWord).length > k) {
      return { brand: firstWord.slice(0, k), title: line.slice(k) };
    }
  }
  return { brand: null, title: line };
}

interface ParsedPrices {
  price: number | null;
  originalPrice: number | null;
  conditions: PriceCondition[];
}

export function pricesFromCard(lines: string[]): ParsedPrices {
  const unlabeled: number[] = [];
  const mains: number[] = [];
  const originals: number[] = [];
  const card: { value: number; label: string }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (SKIP_PRICE_LINE.test(line) || PRICE_RANGE.test(line)) continue;
    const prev = (lines[i - 1] ?? '').trim();
    for (const m of line.matchAll(PRICE_RE)) {
      const value = parseClp(m[1]);
      if (value === null) continue;
      const before = line.slice(0, m.index);
      const alone = before.trim() === '';
      const ctx = `${prev} ${before}`;
      if (ORIGINAL_LABEL.test(before) || /~~\s*$/.test(before) || (alone && ORIGINAL_ALONE.test(prev))) originals.push(value);
      else if (CARD_LABEL.test(ctx)) card.push({ value, label: toPlainText(`${ctx} ${m[0]}`, 120) ?? 'Precio con tarjeta de la tienda' });
      else if (alone && MAIN_ALONE.test(prev)) mains.push(value);
      else unlabeled.push(value);
    }
  }
  const labeledValues = new Set([...originals, ...mains, ...card.map((c) => c.value)]);
  const values = [...new Set(unlabeled.filter((v) => !labeledValues.has(v)))].sort((a, b) => a - b);
  const conditions: PriceCondition[] = card.slice(0, 2).map((c) => ({ label: c.label, price: c.value, requiresStoreCard: true }));
  let price: number | null = null;
  let originalPrice: number | null = originals.length ? Math.max(...originals) : null;

  if (mains.length) {
    // La tienda etiquetó el precio ("Internet", "Oferta"): se usa ese y nada se adivina.
    price = Math.min(...mains);
  } else if (values.length === 1) price = values[0];
  else if (values.length === 2) {
    price = values[0];
    originalPrice ??= values[1];
  } else if (values.length === 3) {
    price = values[1];
    originalPrice ??= values[2];
    conditions.push({
      label: 'Precio más bajo que muestra la tienda en su lista. Suele ser exclusivo con su tarjeta: confírmalo en la tienda.',
      price: values[0],
      requiresStoreCard: true,
    });
  }
  // 4 o más precios sin etiqueta: es ambiguo. Se descarta la tarjeta en vez de adivinar.
  if (originalPrice !== null && price !== null && originalPrice <= price) originalPrice = null;
  return { price, originalPrice, conditions };
}

function pickTitle(alt: string | null, lines: string[], url: string): { title: string | null; brand: string | null } {
  if (alt && !GENERIC_ALT.test(alt) && alt.length >= 6) {
    const dash = /^(.{2,40}?)\s+-\s+(.{4,})$/.exec(alt);
    if (dash) return { brand: dash[1].trim(), title: dash[2].trim() };
    return { title: alt.trim(), brand: null };
  }
  const candidates = lines.filter((l) => l.length >= 8 && !/\$|%|^\d+(\s|$)|^\(\d+\)$|^por\s/i.test(l) && !NOT_TITLE.test(l));
  if (!candidates.length) return { title: null, brand: null };
  const longest = candidates.reduce((a, b) => (b.length > a.length ? b : a));
  return splitGluedBrand(longest, url);
}

/**
 * Extrae tarjetas de producto de un listado. Soporta los dos formatos observados:
 *  A) la tarjeta completa es un enlace: [ imagen · nombre · precios ](url-de-la-ficha)  (Paris, Easy, Falabella)
 *  B) el enlace es solo el nombre y los precios vienen después: [nombre](url) … $precio  (Lider)
 */
export function extractListingItems(md: string, pageUrl: string, max = 40): ListingItem[] {
  let page: URL;
  try {
    page = new URL(pageUrl);
  } catch {
    return [];
  }
  const pageDomain = registrableDomain(page.hostname.toLowerCase());
  const linkRe = /\]\((https?:\/\/[^)\s]+)\)/g;
  const links: { open: number; textEnd: number; end: number; url: URL }[] = [];
  for (const m of md.matchAll(linkRe)) {
    let url: URL;
    try {
      url = new URL(m[1]);
    } catch {
      continue;
    }
    if (!isProductUrl(url, pageDomain)) continue;
    const close = m.index;
    const open = findLinkOpen(md, close);
    if (open < 0 || md[open - 1] === '!') continue; // imagen, no enlace
    links.push({ open, textEnd: close, end: close + m[0].length, url });
  }

  const items: ListingItem[] = [];
  const seen = new Set<string>();
  // Algunas tiendas enlazan la foto y el nombre por separado a la misma ficha: se recuerda la foto.
  const imageByKey = new Map<string, string>();
  for (let k = 0; k < links.length && items.length < max; k++) {
    const l = links[k];
    const inner = md.slice(l.open + 1, l.textEnd);
    let block = inner;
    // Formato B: el texto del enlace no trae precio → los datos están hasta el siguiente enlace de producto.
    const cardHasPrice = HAS_PRICE.test(inner);
    if (!cardHasPrice) {
      // El bloque termina en el siguiente enlace (de cualquier tipo, salvo imágenes): un precio
      // que aparece después de otro enlace no se atribuye a esta tarjeta.
      const rest = md.slice(l.end, l.end + 3000);
      const nextLink = /(?<!!)\[[^\]]*\]\(/.exec(rest);
      block = `${inner}\n${nextLink ? rest.slice(0, nextLink.index) : rest}`;
    }
    const safe = safeUrlOrNull(l.url.toString());
    if (!safe) continue;
    const key = `${l.url.hostname}${l.url.pathname}`.replace(/\/$/, '');
    if (seen.has(key)) continue;

    const alt = FIRST_IMAGE_RE.exec(block);
    const innerImage = FIRST_IMAGE_RE.exec(inner);
    if (innerImage && !imageByKey.has(key)) imageByKey.set(key, innerImage[2]);
    const lines = cleanLines(block);
    const { title: rawTitle, brand } = pickTitle(alt ? alt[1] : null, cardHasPrice ? lines : [cleanLines(inner).join(' ')], l.url.toString());
    const title = toPlainText(rawTitle, 300);
    const { price, originalPrice, conditions } = pricesFromCard(lines);
    if (!title || price === null) continue;
    seen.add(key);

    // "Hervidor 2 litros Por Sodimac": el vendedor viene pegado al nombre en algunas tarjetas.
    let finalTitle = title;
    let sellerName: string | null = null;
    const glued = /^(.{6,}?)\s+Por\s+(\S.{1,40})$/.exec(title);
    if (glued) {
      finalTitle = glued[1].trim();
      sellerName = toPlainText(glued[2], 60);
    }
    const sellerLine = lines.map((x) => /^por\s+(.{2,60})$/i.exec(x)).find(Boolean);
    sellerName ??= sellerLine ? toPlainText(sellerLine[1], 60) : null;
    items.push({
      title: finalTitle,
      brand: toPlainText(brand, 120),
      url: safe,
      price,
      originalPrice,
      conditions,
      imageUrl: safeUrlOrNull(alt?.[2] ?? imageByKey.get(key) ?? null, { requireHttps: true }),
      sellerName,
      sponsored: lines.some((x) => /^patrocinado$/i.test(x)),
    });
  }
  return items;
}

/** Cuántos enlaces distintos a fichas del mismo comercio tiene la página (para reconocer listados). */
export function countProductLinks(md: string, pageUrl: string): number {
  let page: URL;
  try {
    page = new URL(pageUrl);
  } catch {
    return 0;
  }
  const domain = registrableDomain(page.hostname.toLowerCase());
  const set = new Set<string>();
  for (const m of md.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)) {
    try {
      const u = new URL(m[1]);
      if (isProductUrl(u, domain) && u.pathname !== page.pathname) set.add(`${u.hostname}${u.pathname}`);
    } catch {
      /* ignorar */
    }
  }
  return set.size;
}


/**
 * Accesorios que las tiendas devuelven al buscar el producto principal. Caso real (2026-12-03, "televisor"):
 * Easy devolvió "Rack TV Benitto…" y "STREAMING TV ROKU…", que coincidían por "TV" y quedaron recomendados.
 * "lavadora" en Sodimac: "Llave al Muro Lavadora", "Limpia lavadoras", "Instalación de Lavadoras".
 * Si la persona no pidió el accesorio, el ítem no se considera relevante.
 */
const ACCESSORY_WORDS = new Set(
  ['rack', 'soporte', 'mueble', 'repisa', 'base', 'control', 'cable', 'funda', 'carcasa', 'protector', 'mica', 'lamina', 'streaming', 'antena', 'cargador', 'adaptador', 'repuesto', 'filtro', 'cubierta', 'organizador', 'estante', 'kit', 'limpiador', 'bolso', 'estuche', 'correa', 'decodificador', 'chromecast', 'panel', 'proyector', 'llave', 'limpia', 'instalacion', 'servicio', 'manguera', 'extension', 'tapa', 'cubre', 'pedestal', 'bandeja', 'arriendo'].map((w) => tokenize(w)[0]),
);
/** Productos distintos que mencionan el buscado en cualquier posición ("Envisual TV Retroiluminación T2"). */
const OTHER_PRODUCT_WORDS = new Set(['retroiluminacion', 'proyector', 'stick', 'streaming'].map((w) => tokenize(w)[0]));

/** Relevancia de un ítem del listado para lo que la persona busca (0–1). Acepta sinónimos comunes. */
export function listingRelevance(title: string, term: string): number {
  const termTokens = tokenize(term);
  if (!termTokens.length) return 1;
  const words = tokenize(title);
  const matches = sameTerm;
  const has = (x: string) => words.some((w) => matches(x, w));
  // Accesorio = la palabra de accesorio va ANTES del producto buscado ("Rack TV", "Funda … celular").
  // Después no cuenta: "Smart TV 55'' + Control" sigue siendo un televisor.
  const askedAccessory = termTokens.some((x) => ACCESSORY_WORDS.has(x));
  if (!askedAccessory) {
    const firstProduct = words.findIndex((w) => termTokens.some((x) => matches(x, w)));
    if (firstProduct > 0 && words.slice(0, firstProduct).some((w) => ACCESSORY_WORDS.has(w))) return 0;
    if (!termTokens.some((x) => OTHER_PRODUCT_WORDS.has(x)) && words.some((w) => OTHER_PRODUCT_WORDS.has(w))) return 0;
  }
  return termTokens.filter(has).length / termTokens.length;
}
