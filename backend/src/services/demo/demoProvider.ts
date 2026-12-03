import { canonicalKey, evidencedEaseFeatures, parseQuery, ProductResultSchema, tokenize, type ProductResult, type SearchRequest } from '@pausa/shared';
import catalogJson from '../../data/demo-catalog.json' with { type: 'json' };
import { z } from 'zod';
import type { ProductSearchProvider, ProviderContext, ProviderResult } from '../search/providers';

const DemoItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  category: z.string(),
  merchant: z.string(),
  price: z.number().nullable(),
  originalPrice: z.number().nullable(),
  brand: z.string().nullable(),
  model: z.string().nullable(),
  description: z.string().nullable(),
  shippingCost: z.number().nullable(),
  homeDelivery: z.boolean().nullable(),
  storePickup: z.boolean().nullable(),
  deliveryEstimate: z.string().nullable(),
  availability: z.enum(['in_stock', 'out_of_stock', 'unknown']),
  seller: z.object({ name: z.string().nullable(), type: z.enum(['retailer', 'marketplace_seller', 'unknown']) }),
  features: z.array(z.string()),
  keywords: z.array(z.string()),
  priceConditions: z.array(z.object({ label: z.string(), price: z.number().nullable(), requiresStoreCard: z.boolean() })),
});
const CatalogSchema = z.object({
  merchants: z.record(z.string(), z.object({ id: z.string(), name: z.string(), isMarketplace: z.boolean() })),
  products: z.array(DemoItemSchema),
});
export type DemoCatalog = z.infer<typeof CatalogSchema>;

export function loadDemoCatalog(): DemoCatalog {
  // Importado (no leído del disco): viaja dentro del paquete del servidor.
  return CatalogSchema.parse(structuredClone(catalogJson));
}

/**
 * Catálogo DEMOSTRATIVO. Productos, marcas, tiendas y precios ficticios.
 * Sus enlaces apuntan a VITRINA+, la tienda de práctica incluida en el frontend,
 * para poder demostrar la guía de compra sin comercios reales.
 */
export class DemoProvider implements ProductSearchProvider {
  readonly mode = 'demo' as const;
  private readonly catalog: DemoCatalog;

  constructor(private readonly frontendUrl: string, catalog?: DemoCatalog) {
    this.catalog = catalog ?? loadDemoCatalog();
  }

  toProduct(item: DemoCatalog['products'][number], fetchedAt: string): ProductResult {
    const m = this.catalog.merchants[item.merchant];
    const url = `${this.frontendUrl}/vitrina/p/${encodeURIComponent(item.id)}`;
    const p: ProductResult = {
      id: item.id,
      title: item.title,
      brand: item.brand,
      model: item.model,
      canonicalKey: '',
      priceHistory: [{ price: item.price, observedAt: fetchedAt, sourceType: 'demo' }],
      category: item.category,
      description: item.description,
      price: item.price,
      originalPrice: item.originalPrice,
      currency: item.price !== null ? 'CLP' : null,
      merchant: { id: m.id, name: m.name, domain: null, isMarketplace: m.isMarketplace },
      seller: item.seller,
      productUrl: url,
      imageUrl: null,
      availability: item.availability,
      shippingCost: item.shippingCost,
      deliveryEstimate: item.deliveryEstimate,
      homeDelivery: item.homeDelivery,
      storePickup: item.storePickup,
      features: item.features,
      accessibilityFeatures: [],
      sourceUrl: null,
      fetchedAt,
      priceConditions: item.priceConditions,
      sourceType: 'demo',
      sponsored: false,
    };
    p.canonicalKey = canonicalKey(p);
    p.accessibilityFeatures = evidencedEaseFeatures(p);
    return ProductResultSchema.parse(p);
  }

  getById(id: string): ProductResult | null {
    const item = this.catalog.products.find((p) => p.id === id);
    return item ? this.toProduct(item, new Date().toISOString()) : null;
  }

  async search(req: SearchRequest, ctx: ProviderContext): Promise<ProviderResult> {
    ctx.emit.status('searching', 'Estoy buscando productos en el catálogo de demostración');
    const parsed = parseQuery(req.query);
    const termTokens = tokenize(parsed.productTerm || req.query);
    const fetchedAt = new Date().toISOString();

    const scored = this.catalog.products
      .map((item) => {
        const hay = new Set(tokenize(`${item.title} ${item.keywords.join(' ')} ${item.category}`));
        const hits = termTokens.filter((t) => hay.has(t)).length;
        const byCategory = req.category && req.category === item.category;
        return { item, ratio: termTokens.length ? hits / termTokens.length : 0, byCategory };
      })
      .filter((s) => s.ratio >= 0.5 || (s.byCategory && termTokens.length === 0))
      .sort((a, b) => b.ratio - a.ratio);

    ctx.emit.status('reviewing', 'Estoy revisando las alternativas disponibles');
    const products: ProductResult[] = [];
    for (const s of scored) {
      if (ctx.signal?.aborted) break;
      const p = this.toProduct(s.item, fetchedAt);
      products.push(p);
      ctx.emit.product(p);
    }
    if (products.length) ctx.emit.status('found', 'Ya encontré algunas opciones');

    return {
      products,
      sources: [],
      warnings: [{ code: 'demo_mode', message: 'Modo demostración: productos y precios ficticios.' }],
      incomplete: false,
      builtQuery: null,
    };
  }
}
