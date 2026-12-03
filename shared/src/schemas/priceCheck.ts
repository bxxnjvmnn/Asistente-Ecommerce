import { z } from 'zod';
import { formatCLP } from '../format';

/**
 * Confirmación del precio en la ficha individual de la tienda.
 * Una lista de productos (categoría o resultados) puede mostrar un precio desactualizado:
 * antes de comprar, PAUSA puede leer los datos estructurados que publica la propia ficha.
 */
export const PriceCheckRequestSchema = z.object({
  url: z.string().trim().url().max(2000),
  /** Precio que PAUSA mostró (leído de la lista). null si no se conocía. */
  expectedPrice: z.number().int().positive().nullable(),
});
export type PriceCheckRequest = z.infer<typeof PriceCheckRequestSchema>;

export const PriceCheckStatusSchema = z.enum([
  /** La ficha publica el mismo precio que mostró PAUSA. */
  'match',
  /** La ficha publica otro precio. */
  'different',
  /** La ficha no publica un precio legible en sus datos estructurados. */
  'not_verifiable',
  /** La tienda pide iniciar sesión o bloqueó la lectura. */
  'unavailable',
]);
export type PriceCheckStatus = z.infer<typeof PriceCheckStatusSchema>;

export const PriceCheckResponseSchema = z.object({
  url: z.string(),
  status: PriceCheckStatusSchema,
  /** Precio principal de la ficha (el más bajo publicado sin condición conocida); null si no hay. */
  pagePrice: z.number().positive().nullable(),
  /** Todos los precios que publica la ficha en sus datos estructurados (normal, oferta, con tarjeta…). */
  pagePrices: z.array(z.number().positive()).max(10),
  availability: z.enum(['in_stock', 'out_of_stock', 'unknown']),
  pageTitle: z.string().nullable(),
  /** Datos de identidad que publica la ficha (para comprobar que es el mismo producto y variante). */
  pageModel: z.string().nullable().default(null),
  pageBrand: z.string().nullable().default(null),
  /** Vendedor que informa la oferta de la ficha (marketplaces); null si no lo publica. */
  pageSeller: z.string().nullable().default(null),
  /** false = la tienda respondió que la ficha no existe (página no encontrada). */
  pageFound: z.boolean().default(true),
  checkedAt: z.string(),
  /** Explicación en lenguaje sencillo, lista para mostrar o leer en voz alta. */
  message: z.string(),
  cached: z.boolean(),
});
export type PriceCheckResponse = z.infer<typeof PriceCheckResponseSchema>;

/** Compara el precio mostrado con los precios de la ficha y lo explica en lenguaje sencillo. */
export function explainPriceCheck(expected: number | null, pagePrices: number[], availability: PriceCheckResponse['availability']): { status: PriceCheckStatus; pagePrice: number | null; message: string } {
  const stock = availability === 'out_of_stock' ? ' La ficha indica que está agotado.' : availability === 'in_stock' ? ' La ficha indica que hay stock.' : '';
  if (!pagePrices.length) {
    return { status: 'not_verifiable', pagePrice: null, message: `La ficha de la tienda no publica un precio que PAUSA pueda leer. Revisa el precio en la página antes de pagar.${stock}` };
  }
  const sorted = [...new Set(pagePrices)].sort((a, b) => a - b);
  if (expected !== null && sorted.includes(expected)) {
    const others = sorted.filter((p) => p !== expected);
    return {
      status: 'match',
      pagePrice: expected,
      message: `Precio confirmado en la ficha: ${formatCLP(expected)}.${others.length ? ` La ficha también muestra ${others.map(formatCLP).join(' y ')} (por ejemplo, precio normal o con tarjeta).` : ''}${stock}`,
    };
  }
  // Con un solo precio publicado, ese es el precio de la ficha. Con varios, no adivinamos cuál aplica.
  const pagePrice = sorted.length === 1 ? sorted[0] : null;
  const listed = expected !== null ? ` PAUSA mostraba ${formatCLP(expected)}, leído de la lista de la tienda.` : '';
  const shown = sorted.length === 1 ? `La ficha dice ${formatCLP(sorted[0])}.` : `La ficha muestra estos precios: ${sorted.map(formatCLP).join(', ')}.`;
  return { status: 'different', pagePrice, message: `El precio de la ficha es distinto al que mostró PAUSA. ${shown}${listed} Usa el precio de la ficha.${stock}` };
}
