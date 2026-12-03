import { ToolParams, type PriceCheckResponse, type SearchResponse, type ToolName } from '@pausa/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPausaTools } from '../features/assistant-tools/pausaTools';
import { toAgentClientTools, useVoiceBackend } from '../features/voice/provider';
import { useVitrinaCart } from '../features/vitrina/cart';
import { useSearch } from '../store/search';
import { useUi } from '../store/ui';
import { LAVADORAS, product } from './fixtures';

/**
 * Agente simulado con respuestas controladas: recorre las 18 herramientas como lo haría un agente de voz
 * (parámetros JSON → respuesta JSON en texto) sin red, sin Firecrawl y sin ElevenLabs.
 */
const REAL = product({
  id: 'r1', title: 'Lavadora Samsung 9 kg WA90T', brand: 'Samsung', price: 279990, sourceType: 'firecrawl', availability: 'unknown',
  merchant: { id: 'falabella', name: 'Falabella', domain: 'falabella.com', isMarketplace: true },
  productUrl: 'https://www.falabella.com/falabella-cl/product/123456/lavadora/123456',
});

vi.mock('../services/api', async (orig) => {
  const actual = await orig<typeof import('../services/api')>();
  return {
    ...actual,
    searchProducts: vi.fn(async (req: { query: string }): Promise<SearchResponse> => ({
      mode: 'firecrawl', query: req.query, builtQuery: null, products: [...LAVADORAS, REAL], sources: [], warnings: [],
      fetchedAt: '2026-12-02T12:00:00.000Z', incomplete: false, cached: false, timings: null,
    })),
    verifyPrice: vi.fn(async (url: string, expected: number | null): Promise<PriceCheckResponse> => ({
      url, status: 'different', pagePrice: 289990, pagePrices: [289990], availability: 'in_stock', pageTitle: 'Lavadora Samsung 9 kg WA90T',
      pageModel: 'WA90T', pageBrand: 'Samsung', pageSeller: 'Falabella', pageFound: true, checkedAt: '2026-12-02T12:01:00.000Z', cached: false,
      message: `El precio de la ficha es distinto al que mostró PAUSA. PAUSA mostraba ${expected}.`,
    })),
  };
});

const visited: string[] = [];
const agentTools = toAgentClientTools(createPausaTools((to) => visited.push(to)));
const call = async (name: ToolName, params: unknown = {}) => JSON.parse(await agentTools[name](params));

beforeEach(() => {
  useSearch.getState().reset();
  useVitrinaCart.setState({ items: [] });
  useUi.setState({ buy: null });
  visited.length = 0;
});

describe('Contrato del agente: 18 herramientas con respuestas controladas', () => {
  it('el contrato tiene exactamente las 18 herramientas y todas responden JSON { ok, ... }', async () => {
    const names = Object.keys(ToolParams);
    expect(names).toHaveLength(18);
    expect(Object.keys(agentTools).sort()).toEqual([...names].sort());
    for (const n of names as ToolName[]) {
      const r = await call(n, { invalido: { muy: 'raro' }, productId: 42 });
      expect(typeof r.ok).toBe('boolean');
      if (!r.ok) expect(r.error.code).toMatch(/^[a-z_]+$/);
    }
  });

  it('recorrido completo como lo haría el agente: buscar, comparar, confirmar, guiar', async () => {
    const s = await call('searchProducts', { query: 'lavadora', maxPrice: 300000 });
    expect(s.ok).toBe(true);
    expect(s.data.alternatives).toHaveLength(3);
    expect(s.data.alternatives[0]).toHaveProperty('priceText');
    expect(visited).toContain('/');

    expect((await call('filterProducts', { maxPrice: 260000 })).ok).toBe(true);
    const status = await call('getSearchStatus');
    expect(status.data.totalFound).toBe(4);
    expect(status.data.verification).toEqual({ status: expect.stringMatching(/idle|running|done/), checked: expect.any(Number), planned: expect.any(Number) });
    expect((await call('showMoreOptions')).data.alternatives.length).toBeGreaterThan(3);

    const cmp = await call('compareProducts', { productIds: ['l1', 'r1'] });
    expect(cmp.ok).toBe(true);
    expect(visited).toContain('/comparar');

    expect((await call('getProductDetails', { productId: 'r1' })).data.product.fictional).toBe(false);
    expect((await call('getSameProductOffers', { productId: 'r1' })).ok).toBe(true);

    // Confirmar el precio actualiza el producto y la verificación (la ficha manda).
    const cp = await call('confirmPrice', { productId: 'r1' });
    expect(cp).toMatchObject({ ok: true, data: { status: 'different', pagePrice: 289990 } });
    expect(useSearch.getState().products.find((p) => p.id === 'r1')?.price).toBe(289990);
    expect(useSearch.getState().verifications.r1.state).toBe('price_updated');

    const guide = await call('startPurchaseGuide', { productId: 'r1' });
    expect(guide.data.message).toMatch(/no puede ver ni controlar/);
    expect((await call('addToCart', { productId: 'r1', quantity: 1 })).error.code).toBe('external_cart');
    expect((await call('addToCart', { productId: 'l1', quantity: 1 })).ok).toBe(true);
    expect((await call('removeFromCart', { productId: 'l1' })).ok).toBe(true);
    expect((await call('getCartSummary')).data.items).toEqual([]);
    expect((await call('navigateTo', { page: 'accesibilidad' })).ok).toBe(true);
    expect((await call('getPageContext')).data).toHaveProperty('hasResults', true);
    expect((await call('enableAccessibleMode', { enabled: true })).ok).toBe(true);
    const risk = await call('analyzeFraudRisk', { message: 'Paga por transferencia a esta cuenta y envíame el código SMS' });
    expect(risk.data.signals.length).toBeGreaterThan(0);
    expect((await call('showFraudAlert', { reason: 'Piden un código SMS', recommendation: 'No lo compartas' })).ok).toBe(true);
    expect((await call('startLearning')).ok).toBe(true);
  });

  it('por defecto no hay agente conectado: PAUSA usa su motor por reglas, Web Speech y texto', () => {
    expect(useVoiceBackend.getState().agent).toBeNull();
    expect(useVoiceBackend.getState().speech.id).toBe('web-speech');
  });
});
