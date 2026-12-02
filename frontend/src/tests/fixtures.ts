import { canonicalKey, rankProducts, type ProductResult, type RetailGuide } from '@pausa/shared';

export function product(over: Partial<ProductResult> & { id: string; title: string }): ProductResult {
  const p: ProductResult = {
    brand: null, model: null, canonicalKey: '', priceHistory: [], category: 'electrodomesticos', description: null,
    price: null, originalPrice: null, currency: 'CLP',
    merchant: { id: 'demo-vitrina', name: 'VITRINA+ (demo)', domain: null, isMarketplace: false },
    seller: { name: null, type: 'unknown' }, productUrl: 'http://localhost:5173/vitrina/p/x', imageUrl: null,
    availability: 'in_stock', shippingCost: null, deliveryEstimate: null, homeDelivery: null, storePickup: null,
    features: [], accessibilityFeatures: [], sourceUrl: null, fetchedAt: '2026-12-02T12:00:00.000Z', priceConditions: [],
    sourceType: 'demo', sponsored: false,
    ...over,
  };
  p.canonicalKey = canonicalKey(p);
  return p;
}

export const LAVADORAS = [
  product({ id: 'l1', title: 'Lavadora 8 kg con perilla', price: 259990, features: ['Botones físicos grandes'], shippingCost: 0 }),
  product({ id: 'l2', title: 'Lavadora 10 kg inverter', price: 329990, features: ['Pantalla táctil'] }),
  product({ id: 'l3', title: 'Lavadora compacta 7 kg', price: 199990, features: ['Uso sencillo'] }),
];

export function ranked(products = LAVADORAS) {
  return rankProducts(products, { query: 'lavadora', budgetMax: null, requiredFeatures: [], preferences: {} });
}

export const GUIDE: RetailGuide = {
  retailerId: 'vitrina', retailerName: 'VITRINA+ (tienda de práctica)', allowedDomains: [], lastReviewedAt: '2026-12-02', reviewedLayout: null,
  sourceUrls: [], limitations: [],
  steps: [
    { id: 'review_product', title: 'Revisa el producto', instruction: 'Mira el nombre y el precio.', buttonLabels: ['Vendido por'], helpInstruction: 'El precio está junto a la foto.', alternativePaths: [], securityTip: null, verificationStatus: 'verified_public', sourceUrl: null, sensitive: false, checklist: [] },
    { id: 'add_to_cart', title: 'Agrega el producto al carrito', instruction: 'Presiona “Agregar al carro”.', buttonLabels: ['Agregar al carro'], helpInstruction: 'Está debajo del precio.', alternativePaths: ['Elige una opción primero'], securityTip: null, verificationStatus: 'verified_public', sourceUrl: null, sensitive: false, checklist: ['Presioné el botón una vez'] },
    { id: 'login', title: 'Inicia sesión', instruction: 'Ingresa tus datos tú mismo.', buttonLabels: ['Iniciar sesión'], helpInstruction: 'Busca comprar como invitado.', alternativePaths: [], securityTip: 'No compartas tu contraseña.', verificationStatus: 'general', sourceUrl: null, sensitive: true, checklist: [] },
  ],
};
