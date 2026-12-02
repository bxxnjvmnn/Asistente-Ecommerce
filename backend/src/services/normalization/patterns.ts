/** Patrones compartidos por la lectura de fichas y de listas de productos. */

/** Rutas típicas de una ficha de producto individual. */
export const PRODUCT_PATH = [
  /\/product\//i, /\/producto\//i, /\/productos\/[^/]+$/i, /\/p\/[^/]+/i, /\/p\/?$/i, /\/ip\//i, /\/articulo\//i,
  /\/MLC-?\d+/i, /-\d{6,}p\/?$/i, /-\d{5,}(\.html)?$/i, /\/\d{6,}(\/|$)/, /\.html$/i, /\/dp\//i, /\/item\//i,
];

/** Unidades de medida de los precios unitarios ("$2.899 x lt", "$3.663 x kg", "$471 x un"). */
const UNIT = String.raw`(?:lts?|litros?|l|kgs?|kilos?|k|un|unid|unidades?|u|ml|cc|gr|grs|g|mts?|metros?|m2|m|100\s?(?:ml|g|gr|cc))`;

/**
 * Precio en pesos (grupo 1: el número). Se ignoran los accesorios ofrecidos ("+$24.990 puedes llevar…")
 * y los precios por unidad de medida ("$2.899/L", "($2.899 x lt)", "$1.200 x 100 g", "$990 por kilo"):
 * no son el precio del producto.
 * Devuelve una expresión nueva en cada llamada (las expresiones globales guardan estado).
 */
export function priceRegex(): RegExp {
  return new RegExp(String.raw`(?<!\+\s?)\$\s?(\d{1,3}(?:\.\d{3})+|\d{4,})(?![\d.]*\s*(?:\/|x\s?${UNIT}\b|por\s+(?:${UNIT}|litro|kilo|unidad)\b))`, 'g');
}
