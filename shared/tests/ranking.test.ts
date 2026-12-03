import { describe, expect, it } from 'vitest';
import { classifyListing, earlyVerificationReady, nextToVerify, topSettled, canonicalKey, cheapestOf, explainDifferences, dedupeProducts, extractModel, filterProducts, groupSameProduct, rankProducts, sortByPrice, type ProductResult } from '../src';

function make(over: Partial<ProductResult> & { id: string; title: string }): ProductResult {
  const base: ProductResult = {
    id: over.id, title: over.title, brand: null, model: null, canonicalKey: '', priceHistory: [],
    category: 'electrodomesticos', description: null, price: null, originalPrice: null, currency: 'CLP',
    merchant: { id: 'm1', name: 'Tienda 1', domain: 'tienda1.cl', isMarketplace: false },
    seller: { name: null, type: 'unknown' }, productUrl: null, imageUrl: null, availability: 'unknown',
    shippingCost: null, deliveryEstimate: null, homeDelivery: null, storePickup: null, features: [],
    accessibilityFeatures: [], sourceUrl: null, fetchedAt: '2026-12-02T00:00:00.000Z', priceConditions: [],
    sourceType: 'demo', sponsored: false,
  };
  const p = { ...base, ...over };
  p.canonicalKey = over.canonicalKey ?? canonicalKey(p);
  return p;
}

const products = [
  make({ id: 'a', title: 'Lavadora 8 kg carga superior', price: 289_990, features: ['Panel con botones físicos y perilla'], homeDelivery: true, availability: 'in_stock' }),
  make({ id: 'b', title: 'Lavadora 9 kg inverter', price: 349_990, features: ['Pantalla táctil'], availability: 'in_stock' }),
  make({ id: 'c', title: 'Lavadora 7 kg', price: null, availability: 'in_stock' }),
  make({ id: 'd', title: 'Lavadora 6 kg compacta', price: 199_990, shippingCost: 0, availability: 'in_stock' }),
];

describe('rankProducts', () => {
  it('respeta el presupuesto como restricción principal', () => {
    const r = rankProducts(products, { query: 'lavadora', budgetMax: 300_000, requiredFeatures: [], preferences: {} });
    const over = r.find((x) => x.product.id === 'b')!;
    expect(over.withinBudget).toBe(false);
    expect(over.excludedReason).toMatch(/presupuesto/);
    expect(r[r.length - 1].product.id).toBe('b');
  });

  it('precio desconocido no se trata como cero ni como dentro del presupuesto', () => {
    const r = rankProducts(products, { query: 'lavadora', budgetMax: 300_000, requiredFeatures: [], preferences: {} });
    const unknown = r.find((x) => x.product.id === 'c')!;
    expect(unknown.withinBudget).toBeNull();
    expect(unknown.missingInfo.join(' ')).toMatch(/no informa el precio/);
  });

  it('botones físicos solo con evidencia en la ficha', () => {
    const r = rankProducts(products, { query: 'lavadora', budgetMax: null, requiredFeatures: ['botones físicos'], preferences: { physicalButtons: true } });
    expect(r[0].product.id).toBe('a');
    expect(r[0].explanation).toMatch(/botones físicos/);
    expect(r.find((x) => x.product.id === 'd')!.excludedReason).toMatch(/botones físicos/);
  });

  it('explicación en lenguaje sencillo', () => {
    const r = rankProducts(products, { query: 'lavadora', budgetMax: 300_000, requiredFeatures: [], preferences: {} });
    expect(r[0].explanation).toMatch(/^Esta opción podría convenirte porque/);
  });

  it('despacho desconocido no es gratis', () => {
    const r = rankProducts(products, { query: 'lavadora', budgetMax: null, requiredFeatures: [], preferences: {} });
    const a = r.find((x) => x.product.id === 'a')!;
    expect(a.reasons.join(' ')).not.toMatch(/gratis/);
    expect(a.missingInfo.join(' ')).toMatch(/despacho no informado/i);
  });
});

describe('orden, filtros y agrupación', () => {
  it('ordena por precio dejando los desconocidos al final', () => {
    expect(sortByPrice(products).map((p) => p.id)).toEqual(['d', 'a', 'b', 'c']);
    expect(sortByPrice(products, 'desc').map((p) => p.id)).toEqual(['b', 'a', 'd', 'c']);
  });
  it('más económica usa solo precios conocidos', () => {
    expect(cheapestOf(products)?.id).toBe('d');
  });
  it('filtro de precio excluye precios desconocidos salvo que se pidan', () => {
    expect(filterProducts(products, { priceMax: 300_000 }).map((p) => p.id)).toEqual(['a', 'd']);
    expect(filterProducts(products, { priceMax: 300_000, includeUnknownPrice: true }).map((p) => p.id)).toContain('c');
  });
  it('extrae modelo y agrupa el mismo producto entre comercios', () => {
    expect(extractModel('Lavadora Samsung WA13T5260BY 13 kg')).toBe('WA13T5260BY');
    expect(extractModel('Lavadora 9KG blanca')).toBeNull();
    const x = make({ id: 'x', title: 'Samsung WA13T5260BY', brand: 'Samsung', model: 'WA13T5260BY', price: 300_000 });
    const y = make({ id: 'y', title: 'Lavadora Samsung WA13T5260BY 13kg', brand: 'Samsung', model: 'WA13T5260BY', price: 280_000, merchant: { id: 'm2', name: 'Tienda 2', domain: 't2.cl', isMarketplace: null } });
    const groups = groupSameProduct([x, y, products[0]]);
    const g = groups.find((gg) => gg.offers.length === 2)!;
    expect(g.merchantCount).toBe(2);
    expect(g.minPrice).toBe(280_000);
  });
  it('elimina duplicados por URL', () => {
    const p1 = make({ id: '1', title: 'A', productUrl: 'https://www.t.cl/p/1?utm=x' });
    const p2 = make({ id: '2', title: 'A distinto', productUrl: 'https://t.cl/p/1' });
    expect(dedupeProducts([p1, p2])).toHaveLength(1);
  });
});

describe('prioridad de la explicación', () => {
  it('con "fácil de usar" menciona primero la evidencia de facilidad de uso', () => {
    const p = make({ id: 'e', title: 'Lavadora 8 kg', price: 250_000, shippingCost: 0, features: ['Panel con perilla y botones físicos'], availability: 'in_stock' });
    const q = make({ id: 'f', title: 'Lavadora 7 kg', price: 200_000, availability: 'in_stock' });
    const r = rankProducts([p, q], { query: 'lavadora', budgetMax: 300_000, requiredFeatures: [], preferences: { easyToUse: true } });
    const e = r.find((x) => x.product.id === 'e')!;
    expect(e.explanation).toMatch(/presupuesto y la tienda menciona botones físicos/);
  });
});

describe('Diferencias en lenguaje sencillo (solo con datos de las tiendas)', () => {
  it('explica precio, despacho, facilidad de uso y datos faltantes sin inventar', () => {
    const a = make({ id: 'da', title: 'Lavadora 8 kg', price: 250_000, shippingCost: 0, features: ['Perilla y botones físicos'] });
    const b = make({ id: 'db', title: 'Lavadora 9 kg', price: 280_000, merchant: { id: 'm2', name: 'Tienda 2', domain: 't2.cl', isMarketplace: null } });
    const c = make({ id: 'dc', title: 'Lavadora 7 kg', price: null });
    const r = rankProducts([a, b, c], { query: 'lavadora', budgetMax: 260_000, requiredFeatures: [], preferences: {} });
    const pos = (id: string) => r.findIndex((x) => x.product.id === id) + 1;
    const text = explainDifferences(r);
    expect(text).toContain(`La opción ${pos('da')} es la más económica: $250.000, $30.000 menos que la opción ${pos('db')}`);
    expect(text).toContain(`La opción ${pos('dc')} no informa su precio`);
    expect(text).toContain('informa despacho gratis');
    expect(text).toContain('botones físicos');
    expect(text).toMatch(/supera tu presupuesto/);
    expect(text).not.toMatch(/stock disponible|garantía/);
  });
});

describe('Precio anormalmente bajo: revisión adicional, no exclusión', () => {
  const lavadoras = [
    make({ id: 'l1', title: 'Lavadora Carga Superior 16 kg', price: 329_990, availability: 'in_stock', sourceType: 'firecrawl' }),
    make({ id: 'l2', title: 'Lavadora Automática 9 kg', price: 249_990, availability: 'in_stock', sourceType: 'firecrawl' }),
    make({ id: 'l3', title: 'Lavadora Frontal 10 kg', price: 399_990, availability: 'in_stock', sourceType: 'firecrawl' }),
    make({ id: 'l4', title: 'Lavadora 12 kg Inverter', price: 289_990, availability: 'in_stock', sourceType: 'firecrawl' }),
    make({ id: 'x', title: 'Lavadora Mini 3 kg', price: 39_990, availability: 'in_stock', sourceType: 'firecrawl' }),
  ];
  const crit = { query: 'lavadora', budgetMax: null, requiredFeatures: [], preferences: {} };

  it('no queda primero, no se presenta como "la más económica", lleva aviso y NO se excluye', () => {
    const r = rankProducts(lavadoras, crit);
    expect(r[0].product.id).not.toBe('x');
    const x = r.find((v) => v.product.id === 'x')!;
    expect(x.priceOutlier).toBe(true);
    expect(x.notices.join(' ')).toMatch(/PAUSA revisa su ficha/);
    expect(x.reasons).not.toContain('es la opción más económica de esta búsqueda');
    expect(x.excludedReason).toBeNull();
  });

  it('se pide revisar su ficha además de las 3 mejores; con la ficha confirmada cambia el aviso y sube', () => {
    const r = rankProducts(lavadoras, crit);
    const plan = nextToVerify({ ranked: r, attempted: new Set(), outliersAttempted: new Set(), searchDone: true, finishedStores: 5 });
    expect(plan.ids).toHaveLength(3);
    expect(plan.outliers).toEqual(['x']);
    const confirmed = { state: 'confirmed' as const, label: 'Precio confirmado', detail: '', checkedAt: '', pagePrice: 39_990, checks: {} as never };
    const after = rankProducts(lavadoras, { ...crit, verifications: { x: confirmed } });
    const x = after.find((v) => v.product.id === 'x')!;
    expect(x.notices.join(' ')).toMatch(/La ficha de la tienda confirma este precio/);
    expect(x.score).toBeGreaterThan(r.find((v) => v.product.id === 'x')!.score);
  });

  it('con pocos precios no se aplica (no hay con qué comparar)', () => {
    const r = rankProducts(lavadoras.slice(2), crit);
    expect(r.find((v) => v.product.id === 'x')!.notices).toEqual([]);
  });
});

describe('Producto principal, accesorios, repuestos e instalación según la intención', () => {
  it('casos reales: se excluyen si la persona no los pidió, con el motivo escrito', () => {
    const items = [
      make({ id: 'a', title: 'Llave al Muro Lavadora Mossini Plateado', price: 16_990 }),
      make({ id: 'b', title: 'Instalación de Lavadoras o Secadoras', price: 33_990 }),
      make({ id: 'c', title: 'Limpia lavadoras 100 gr.', price: 1_890 }),
      make({ id: 'd', title: 'Lavadora Carga Superior 16 kg', price: 329_990 }),
    ];
    const r = rankProducts(items, { query: 'lavadora', budgetMax: null, requiredFeatures: [], preferences: {} });
    expect(r.find((x) => x.product.id === 'a')).toMatchObject({ kind: 'spare_part', excludedReason: expect.stringMatching(/Parece un repuesto/) });
    expect(r.find((x) => x.product.id === 'b')).toMatchObject({ kind: 'installation', excludedReason: expect.stringMatching(/servicio de instalación/) });
    expect(r.find((x) => x.product.id === 'c')).toMatchObject({ kind: 'complementary' });
    expect(r[0].product.id).toBe('d');
  });

  it('si la persona busca el repuesto o el soporte, no se descarta', () => {
    expect(classifyListing('Filtro de pelusas para lavadora LG', 'filtro lavadora')).toMatchObject({ kind: 'main', intended: true });
    expect(classifyListing('Manguera desagüe lavadora 2 m', 'repuesto lavadora')).toMatchObject({ kind: 'spare_part', intended: true });
    expect(classifyListing('Soporte TV pared 32-55"', 'soporte tv')).toMatchObject({ intended: true });
    expect(classifyListing('Instalación de Lavadoras o Secadoras', 'instalación lavadora')).toMatchObject({ intended: true });
    expect(classifyListing('Manguera desagüe lavadora 2 m', 'lavadora')).toMatchObject({ kind: 'spare_part', intended: false });
  });

  it('variantes y reacondicionados: se muestran (los reacondicionados con aviso)', () => {
    expect(classifyListing('Lavadora 9 kg Blanca', 'lavadora')).toMatchObject({ kind: 'main', intended: true });
    expect(classifyListing('Apple iPhone 13 128gb Reacondicionado', 'celular')).toMatchObject({ kind: 'refurbished', intended: true });
  });
});

describe('Verificación anticipada', () => {
  const tvs = Array.from({ length: 4 }, (_, i) => make({ id: `t${i}`, title: `Smart TV ${40 + i}"`, price: 200_000 + i * 10_000, sourceType: 'firecrawl' }));
  const crit = { query: 'televisor', budgetMax: null, requiredFeatures: [], preferences: {} };

  it('empieza con 3 alternativas y 2 tiendas terminadas, sin esperar al resto', () => {
    const r = rankProducts(tvs, crit);
    expect(earlyVerificationReady({ ranked: r, searchDone: false, finishedStores: 1 })).toBe(false);
    expect(earlyVerificationReady({ ranked: r.slice(0, 2), searchDone: false, finishedStores: 3 })).toBe(false);
    expect(earlyVerificationReady({ ranked: r, searchDone: false, finishedStores: 2 })).toBe(true);
    expect(nextToVerify({ ranked: r, attempted: new Set(), outliersAttempted: new Set(), searchDone: false, finishedStores: 2 }).ids).toEqual(['t0', 't1', 't2']);
  });

  it('nunca revisa dos veces la misma ficha ni supera el máximo', () => {
    const r = rankProducts(tvs, crit);
    const plan = nextToVerify({ ranked: r, attempted: new Set(['t0', 't1', 't2', 'z1', 'z2']), outliersAttempted: new Set(), searchDone: true, finishedStores: 6 });
    expect(plan.ids).toEqual([]);
  });

  it('"listas": las 3 mejores revisadas o pendientes; mientras busca, hacen falta 3', () => {
    const pending = { state: 'pending' as const, label: '', detail: '', checkedAt: '', pagePrice: null, checks: {} as never };
    const r = rankProducts(tvs, { ...crit, verifications: { t0: pending, t1: pending, t2: pending } });
    expect(topSettled(r, 3, false)).toBe(true);
    expect(topSettled(rankProducts(tvs.slice(0, 2), crit), 3, false)).toBe(false);
  });
});

describe('Necesidad con sinónimos de las tiendas', () => {
  it('"Smart TV 55" cuenta como televisor igual que un título que dice "Televisor"', () => {
    const tvs = [
      make({ id: 'tv1', title: 'Televisor 50" UHD Caixun', price: 249_990 }),
      make({ id: 'tv2', title: "LED Smart TV 55'' 4K Samsung", price: 249_990 }),
    ];
    const r = rankProducts(tvs, { query: 'televisor', budgetMax: null, requiredFeatures: [], preferences: {} });
    expect(r.find((x) => x.product.id === 'tv2')!.breakdown.need).toBe(1);
    expect(r[0].score).toBe(r[1].score);
  });
});
