import { describe, expect, it } from 'vitest';
import { canonicalKey, extractModel, groupFor, groupSameProduct, productIdentity, sameProduct, type ProductResult } from '../src';

let n = 0;
function offer(merchant: string, title: string, price: number | null, extra: Partial<ProductResult> = {}): ProductResult {
  const p: ProductResult = {
    id: `o${++n}`, title, brand: null, model: null, canonicalKey: '', priceHistory: [], category: null, description: null,
    price, originalPrice: null, currency: 'CLP', merchant: { id: merchant.toLowerCase(), name: merchant, domain: null, isMarketplace: null },
    seller: { name: null, type: 'unknown' }, productUrl: null, imageUrl: null, availability: 'unknown', shippingCost: null,
    deliveryEstimate: null, homeDelivery: null, storePickup: null, features: [], accessibilityFeatures: [], sourceUrl: null,
    fetchedAt: '2026-12-02T00:00:00.000Z', priceConditions: [], sourceType: 'firecrawl', sponsored: false, ...extra,
  };
  p.model = extra.model ?? extractModel(title);
  p.canonicalKey = canonicalKey(p);
  return p;
}
const ids = (t: string, brand: string | null = null) => productIdentity({ title: t, brand, model: null });

// Títulos tomados de la muestra real del 2026-12-02 (precios de ese día).
describe('Mismo producto entre tiendas', () => {
  it('no toma normas o tecnologías como código de modelo', () => {
    expect(extractModel('Smart TV QLED 50 Pulgadas 4K HDR10 Dolby Audio')).toBeNull();
    expect(extractModel('Celular Galaxy A57 5G 256GB 2026')).toBeNull();
    expect(extractModel('Microondas Digital 20 Litros Negro TH-MW20DN')).toBe('TH-MW20DN');
  });

  it('agrupa por código de modelo aunque cambie el formato (TH20S01 = TH-20S01) y aunque una tienda no informe la marca', () => {
    const groups = groupSameProduct([
      offer('Ripley', 'MICROONDAS THOMAS ESPEJADO TH20S01', 74_990),
      offer('Easy', 'Microondas TH-20S01 20 litros Thomas', 54_990),
      offer('Falabella', 'Microondas Digital 25 Litros Inox UT-25Kromm', 109_990),
      offer('Sodimac', 'Microondas Digital 25 Litros Inox UT-25Kromm', 109_990),
      offer('Easy', 'Microondas digital 25 litros UT-25KROMM gris Ursus Trotter', 79_990),
    ]);
    const thomas = groups.find((g) => g.title.includes('TH-20S01'))!;
    expect(thomas.offers.map((o) => o.merchant.name)).toEqual(['Easy', 'Ripley']);
    expect(thomas.minPrice).toBe(54_990);
    expect(thomas.basis).toContain('modelo TH20S01');
    // "Inox" (plateado) y "gris" son colores distintos según la tienda: no se agrupan.
    const ut = groups.filter((g) => g.offers.some((o) => /UT-25/i.test(o.title)));
    expect(ut).toHaveLength(2);
    expect(ut.find((g) => g.offers.length === 2)!.merchantCount).toBe(2);
  });

  it('código corto dentro del largo solo con el mismo tamaño informado (U8000H ⊂ UN50U8000HGXZS, 50")', () => {
    const a = ids('SMART TV SAMSUNG LED 4K UHD 50” UN50U8000HGXZS');
    const b = ids("Samsung LED Smart TV 50'' 4K Crystal UHD Vision AI U8000H 2026");
    const r = sameProduct(a, b);
    expect(r.match).toBe(true);
    expect(r.basis).toContain('50 pulgadas');
    const c = ids('Samsung LED Smart TV 55" 4K U8000H 2026');
    expect(sameProduct(a, c)).toMatchObject({ match: false });
  });

  it('celulares sin código: misma línea y almacenamiento; distinto almacenamiento o reacondicionado no se agrupan', () => {
    const hites = ids('Smartphone Samsung Galaxy A57 / 5G / 128 GB / Awesome Gray / Liberado');
    const paris = ids('Samsung Galaxy A57 5G 128GB - Navy');
    const falabella256 = ids('Celular Samsung Galaxy A57 256GB');
    expect(sameProduct(hites, paris)).toMatchObject({ match: false, reason: expect.stringMatching(/Color/) });
    expect(sameProduct(paris, falabella256)).toMatchObject({ match: false, reason: expect.stringMatching(/128 GB y 256 GB/) });
    const nuevo = ids('Samsung Galaxy S22 Ultra 5G 128GB Negro');
    const reac = ids('Samsung Galaxy S22 Ultra 5G 128GB - Reacondicionado - Negro');
    expect(sameProduct(nuevo, reac)).toMatchObject({ match: false, reason: expect.stringMatching(/reacondicionado/) });
    const a = ids('Celular Galaxy A27 5G 128 GB Awesome Black', 'Samsung');
    const b = ids('Smartphone Samsung Galaxy A27 / 5G / 128 GB / Black / Liberado');
    expect(sameProduct(a, b)).toMatchObject({ match: true });
  });

  it('nombres parecidos sin identificador común no se agrupan', () => {
    const a = ids('Smart TV QLED 50 Pulgadas 4K UHD HDR VIDAA');
    const b = ids('Televisor 50 Pulgadas QLED 4K UHD Smart TV VIDAA con Dolby Audio');
    expect(sameProduct(a, b).match).toBe(false);
  });

  it('variantes de tamaño, envase o cantidad no se agrupan', () => {
    expect(sameProduct(ids('Detergente Líquido en Cápsulas Arm & Hammer 5 en 1 42 un.'), ids('Detergente Líquido en Cápsulas Arm & Hammer 5 en 1 14 un.')).match).toBe(false);
    expect(sameProduct(ids('Microondas MM20FBM negro 20 lt'), ids('Microondas Mademsa MM28FB negro 28 lt')).match).toBe(false);
  });

  it('un producto entra al grupo solo si coincide con todas sus ofertas', () => {
    const list = [
      offer('A', 'Galaxy A27 5G 128 GB', 250_000, { brand: 'Samsung' }),
      offer('B', 'Samsung Galaxy A27 128GB Negro', 260_000),
      offer('C', 'Samsung Galaxy A27 128GB Azul', 255_000),
    ];
    const g = groupSameProduct(list);
    expect(g.find((x) => x.offers.length === 2)!.offers.map((o) => o.merchant.id).sort()).toEqual(['a', 'b']);
    expect(groupFor(list, list[2].id)).toBeNull();
  });
});
