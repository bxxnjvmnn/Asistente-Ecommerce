import { z } from 'zod';

/**
 * Modelo normalizado de un producto.
 *
 * Regla de oro: lo desconocido es `null`. Nunca se inventa un dato.
 * - Un precio inexistente NO es 0.
 * - Un despacho desconocido NO es gratis (shippingCost: null).
 */
export const SourceTypeSchema = z.enum(['firecrawl', 'demo']);
export type SourceType = z.infer<typeof SourceTypeSchema>;

export const SellerTypeSchema = z.enum(['retailer', 'marketplace_seller', 'unknown']);
export type SellerType = z.infer<typeof SellerTypeSchema>;

export const AvailabilitySchema = z.enum(['in_stock', 'out_of_stock', 'unknown']);
export type Availability = z.infer<typeof AvailabilitySchema>;

export const PriceConditionSchema = z.object({
  /** Ej.: "Precio exclusivo con tarjeta CMR" */
  label: z.string().max(200),
  price: z.number().positive().nullable(),
  requiresStoreCard: z.boolean(),
});
export type PriceCondition = z.infer<typeof PriceConditionSchema>;

export const MerchantSchema = z.object({
  id: z.string().max(80),
  name: z.string().max(120),
  domain: z.string().max(255).nullable(),
  /** El comercio opera además como marketplace (vende productos de terceros). */
  isMarketplace: z.boolean().nullable(),
});
export type Merchant = z.infer<typeof MerchantSchema>;

export const SellerSchema = z.object({
  name: z.string().max(160).nullable(),
  type: SellerTypeSchema,
});
export type Seller = z.infer<typeof SellerSchema>;

/**
 * Observación puntual de precio. Hoy cada producto trae una sola (la consulta actual);
 * el modelo queda listo para historial de precios y actualizaciones periódicas
 * cuando exista una base de datos.
 */
export const PriceObservationSchema = z.object({
  price: z.number().positive().nullable(),
  observedAt: z.string(),
  sourceType: SourceTypeSchema,
});
export type PriceObservation = z.infer<typeof PriceObservationSchema>;

export const ProductResultSchema = z.object({
  id: z.string().max(200),
  title: z.string().min(1).max(300),
  brand: z.string().max(120).nullable(),
  /** Modelo o SKU del fabricante cuando la fuente lo informa. */
  model: z.string().max(120).nullable(),
  /**
   * Clave para agrupar el mismo producto en distintos comercios
   * (marca + modelo normalizados, o título normalizado si no hay modelo).
   */
  canonicalKey: z.string().max(300),
  priceHistory: z.array(PriceObservationSchema).max(500),
  category: z.string().max(120).nullable(),
  description: z.string().max(2000).nullable(),
  price: z.number().positive().nullable(),
  originalPrice: z.number().positive().nullable(),
  currency: z.string().max(8).nullable(),
  merchant: MerchantSchema,
  seller: SellerSchema,
  productUrl: z.string().url().nullable(),
  imageUrl: z.string().url().nullable(),
  availability: AvailabilitySchema,
  /** null = desconocido. 0 solo si la tienda lo informa explícitamente como gratis. */
  shippingCost: z.number().min(0).nullable(),
  deliveryEstimate: z.string().max(200).nullable(),
  homeDelivery: z.boolean().nullable(),
  storePickup: z.boolean().nullable(),
  features: z.array(z.string().max(200)).max(30),
  /** Solo características respaldadas por el texto de la fuente. */
  accessibilityFeatures: z.array(z.string().max(200)).max(20),
  sourceUrl: z.string().url().nullable(),
  fetchedAt: z.string(),
  priceConditions: z.array(PriceConditionSchema).max(10),
  sourceType: SourceTypeSchema,
  sponsored: z.boolean(),
});
export type ProductResult = z.infer<typeof ProductResultSchema>;
