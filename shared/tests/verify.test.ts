import { describe, expect, it } from 'vitest';
import { assessPriceCheck, canonicalKey, explainPriceCheck, pageIdentityConflict, rankProducts, type PriceCheckResponse, type ProductResult } from '../src';

function make(over: Partial<ProductResult> & { id: string; title: string }): ProductResult {
  const base: ProductResult = {
    id: over.id, title: over.title, brand: null, model: null, canonicalKey: '', priceHistory: [],
    category: 'tecnologia', description: null, price: null, originalPrice: null, currency: 'CLP',
    merchant: { id: 'lider', name: 'Lider', domain: 'lider.cl', isMarketplace: true },
    seller: { name: null, type: 'unknown' }, productUrl: 'https://www.lider.cl/ip/tv/x/00000000000009', imageUrl: null, availability: 'unknown',
    shippingCost: null, deliveryEstimate: null, homeDelivery: null, storePickup: null, features: [],
    accessibilityFeatures: [], sourceUrl: null, fetchedAt: '2026-12-02T00:00:00.000Z', priceConditions: [],
    sourceType: 'firecrawl', sponsored: false,
  };
  const p = { ...base, ...over };
  p.canonicalKey = canonicalKey(p);
  return p;
}

function check(expected: number | null, prices: number[], over: Partial<PriceCheckResponse> = {}): PriceCheckResponse {
  const availability = over.availability ?? 'in_stock';
  return {
    url: 'https://www.lider.cl/ip/tv/x/00000000000009', pagePrices: prices, availability, pageTitle: null, pageModel: null, pageBrand: null, pageSeller: null, pageFound: true,
    checkedAt: '2026-12-02T10:00:00.000Z', cached: false, ...explainPriceCheck(expected, prices, availability), ...over,
  };
}

describe('Revisión de la ficha individual', () => {
  const tv = make({ id: 'tv', title: 'Smart TV Samsung 50" UHD UN50DU7000', brand: 'Samsung', price: 299_990, priceConditions: [{ label: 'Con tarjeta', price: 279_990, requiresStoreCard: true }] });

  it('precio y producto coinciden: confirmado; el precio con tarjeta se confirma solo si la ficha lo publica', () => {
    const v = assessPriceCheck(tv, check(299_990, [299_990], { pageTitle: 'Smart TV 50" UHD UN50DU7000', pageBrand: 'Samsung' }));
    expect(v.state).toBe('confirmed');
    expect(v.checks).toMatchObject({ name: 'ok', model: 'ok', variant: 'ok', price: 'ok', conditionalPrice: 'unknown', availability: 'ok' });
    expect(v.detail).toMatch(/tarjeta no aparece/);
    expect(assessPriceCheck(tv, check(299_990, [299_990, 279_990])).checks.conditionalPrice).toBe('ok');
  });

  it('caso real de Lider: la lista estaba desactualizada y la ficha dice agotado', () => {
    const v = assessPriceCheck(make({ id: 'l', title: 'Smart TV QLED 50"', price: 249_860 }), check(249_860, [335_990], { availability: 'out_of_stock' }));
    expect(v.state).toBe('out_of_stock');
    expect(v.checks.price).toBe('different');
  });

  it('otra variante en la ficha (otro tamaño): no es el mismo producto', () => {
    expect(pageIdentityConflict(tv, { pageTitle: 'Smart TV Samsung 55" UHD UN55DU7000', pageModel: null, pageBrand: 'Samsung' })).toMatch(/Variante distinta|Modelo distinto/);
    const v = assessPriceCheck(tv, check(299_990, [349_990], { pageTitle: 'Smart TV Samsung 55" UHD UN55DU7000' }));
    expect(v.state).toBe('other_product');
  });

  it('un código más largo en la ficha no es un conflicto (U8000H dentro de UN50U8000HGXZS)', () => {
    const t = make({ id: 'u', title: 'Smart TV Samsung 50" U8000H', brand: 'Samsung', price: 1 });
    expect(pageIdentityConflict(t, { pageTitle: 'Samsung UN50U8000HGXZS', pageModel: 'UN50U8000HGXZS', pageBrand: 'Samsung' })).toBeNull();
  });

  it('precio distinto y único: se actualiza; varios precios sin coincidencia o ficha ilegible: pendiente', () => {
    expect(assessPriceCheck(tv, check(299_990, [319_990])).state).toBe('price_updated');
    expect(assessPriceCheck(tv, check(299_990, [319_990, 309_990])).state).toBe('pending');
    expect(assessPriceCheck(tv, check(299_990, [])).state).toBe('pending');
    const blocked = assessPriceCheck(tv, { ...check(299_990, []), status: 'unavailable', availability: 'unknown' });
    expect(blocked.state).toBe('pending');
    expect(blocked.checks.link).toBe('unknown');
  });

  it('la recomendación usa la revisión: excluye agotados y otra variante, y explica la confirmación', () => {
    const a = make({ id: 'a', title: 'Televisor 50" A', price: 200_000, shippingCost: 5_000, availability: 'in_stock' });
    const b = make({ id: 'b', title: 'Televisor 50" B', price: 190_000, availability: 'in_stock' });
    const verifications = {
      a: assessPriceCheck(a, check(200_000, [200_000])),
      b: assessPriceCheck(b, check(190_000, [190_000], { availability: 'out_of_stock' })),
    };
    const r = rankProducts([a, b], { query: 'televisor', budgetMax: null, requiredFeatures: [], preferences: {}, verifications });
    expect(r[0].product.id).toBe('a');
    expect(r[0].reasons).toContain('su precio está confirmado en la ficha de la tienda');
    expect(r[0].totalCost).toBe(205_000);
    expect(r[1].excludedReason).toMatch(/agotado/);
    expect(r[1].totalCost).toBeNull(); // despacho desconocido: no se calcula un total
  });

  it('la ficha ya no existe: se excluye de la recomendación', () => {
    const v = assessPriceCheck(tv, { ...check(299_990, []), status: 'unavailable', availability: 'unknown', pageFound: false });
    expect(v.state).toBe('page_missing');
    expect(v.checks.link).toBe('different');
    const r = rankProducts([tv], { query: 'tv', budgetMax: null, requiredFeatures: [], preferences: {}, verifications: { tv: v } });
    expect(r[0].excludedReason).toMatch(/no existe/);
  });

  it('caso real Hites (2026-12-02): el SKU interno numérico de la ficha no es otro modelo', () => {
    const mw = make({ id: 'h', title: 'Microondas Mademsa MM20FBM / 20 Litros / 650W', price: 44_990, merchant: { id: 'hites', name: 'Hites', domain: 'hites.com', isMarketplace: false } });
    const v = assessPriceCheck(mw, check(44_990, [44_990], { pageTitle: 'Microondas Mademsa MM20FBM / 20 Litros / 650W', pageModel: '963487001' }));
    expect(v.state).toBe('confirmed');
    expect(v.checks.model).toBe('ok');
  });

  it('caso real Falabella (2026-12-02): la lista decía $39.990 y la ficha $79.990', () => {
    const mw = make({ id: 'f', title: 'Microondas 20 Litros RMM-20-W Blanco', price: 39_990 });
    const v = assessPriceCheck(mw, check(39_990, [79_990], { pageTitle: 'Microondas Recco 20 Litros RMM-20-W Blanco', pageSeller: 'Falabella' }));
    expect(v.state).toBe('price_updated');
    expect(v.pagePrice).toBe(79_990);
  });
});

