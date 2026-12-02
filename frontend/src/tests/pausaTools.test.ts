import { beforeEach, describe, expect, it } from 'vitest';
import { createPausaTools } from '../features/assistant-tools/pausaTools';
import { useVitrinaCart } from '../features/vitrina/cart';
import { useSearch } from '../store/search';
import { useUi } from '../store/ui';
import { LAVADORAS, product } from './fixtures';

const REAL = product({
  id: 'r1', title: 'Lavadora 9 kg DEMO-REAL', price: 279990, sourceType: 'firecrawl', availability: 'unknown',
  merchant: { id: 'falabella', name: 'Falabella', domain: 'falabella.com', isMarketplace: true },
  productUrl: 'https://www.falabella.com/falabella-cl/product/123456/lavadora/123456',
});

function setResults(products = [...LAVADORAS, REAL]) {
  useSearch.setState({
    status: 'done', products, mode: 'demo', visibleCount: 3,
    criteria: { query: 'lavadora', productTerm: 'lavadora', budgetMax: 300000, requiredFeatures: [], preferences: { easyToUse: false, homeDelivery: false, physicalButtons: false, largeText: false, cheap: false }, category: null },
  });
}

describe('Herramientas del asistente (contrato con el agente de voz)', () => {
  const visited: string[] = [];
  const tools = createPausaTools((to) => visited.push(to));
  beforeEach(() => {
    useSearch.getState().reset();
    useVitrinaCart.setState({ items: [] });
    useUi.setState({ buy: null });
    visited.length = 0;
  });

  it('valida los parámetros antes de ejecutar', async () => {
    expect(await tools.getProductDetails({})).toMatchObject({ ok: false, error: { code: 'invalid_params' } });
    expect(await tools.navigateTo({ page: 'https://evil.example' })).toMatchObject({ ok: false });
    expect(visited).toEqual([]);
  });

  it('entrega tres alternativas con los datos desconocidos dichos explícitamente', async () => {
    setResults();
    const r = await tools.getSearchStatus({});
    if (!r.ok) throw new Error('debería responder');
    const data = r.data as { alternatives: { priceText: string; shippingText: string; availabilityText: string }[]; differences: string };
    expect(data.alternatives).toHaveLength(3);
    const real = (await tools.getProductDetails({ productId: 'r1' })) as { ok: true; data: { product: { shippingText: string; availabilityText: string; fictional: boolean } } };
    expect(real.data.product).toMatchObject({ shippingText: 'despacho no informado por la tienda', availabilityText: 'disponibilidad no informado por la tienda', fictional: false });
    expect(data.differences).toMatch(/más económica/);
  });

  it('no actúa sobre el carrito de una tienda externa; sí en VITRINA+ (ficticia)', async () => {
    setResults();
    expect(await tools.addToCart({ productId: 'r1', quantity: 1 })).toMatchObject({ ok: false, error: { code: 'external_cart' } });
    expect(await tools.addToCart({ productId: 'l1', quantity: 2 })).toMatchObject({ ok: true });
    const sum = await tools.getCartSummary({});
    // l1 informa precio y despacho gratis: el total se calcula con código, no lo estima el agente.
    expect(sum).toMatchObject({ ok: true, data: { subtotalText: '$519.980', totalText: '$519.980' } });
    // Sin despacho informado se aplica la tarifa ficticia de VITRINA+, igual que en la pantalla del carro.
    useVitrinaCart.getState().add(LAVADORAS[1]);
    expect(await tools.getCartSummary({})).toMatchObject({ ok: true, data: { totalText: '$855.960' } });
  });

  it('recorrido de aceptación del equipo: TV 55" $179.990 + despacho $4.990 = $184.980', async () => {
    const tv55 = product({ id: 'demo-032', title: 'Smart TV 55" 4K UHD', price: 179990, shippingCost: 4990 });
    setResults([tv55]);
    expect(await tools.addToCart({ productId: 'demo-032', quantity: 1 })).toMatchObject({ ok: true });
    expect(await tools.getCartSummary({})).toMatchObject({ ok: true, data: { subtotalText: '$179.990', totalText: '$184.980' } });
  });

  it('no inventa productos: un id desconocido es un error', async () => {
    setResults();
    expect(await tools.startPurchaseGuide({ productId: 'inventado' })).toMatchObject({ ok: false, error: { code: 'not_found' } });
    expect(await tools.confirmPrice({ productId: 'l1' })).toMatchObject({ ok: false, error: { code: 'demo_mode' } });
  });

  it('preparar la compra abre la ventana de ayuda, sin abrir la tienda', async () => {
    setResults();
    const r = await tools.startPurchaseGuide({ productId: 'r1' });
    expect(r).toMatchObject({ ok: true });
    expect(useUi.getState().buy?.id).toBe('r1');
  });
});
