import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { ProductResult, SearchStreamEvent } from '@pausa/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAssistant } from '../features/conversation/assistant';
import { displayOrder, rankFrom } from '../features/recommendations/useRanked';
import { cancelAutoVerify } from '../features/verification/autoVerify';
import { useHealth } from '../store/health';
import { DEFAULT_PREFERENCES, usePreferences } from '../store/preferences';
import { useSearch } from '../store/search';
import { HomePage } from '../pages/HomePage';
import { product } from './fixtures';

/**
 * Resultados progresivos con Firecrawl SIMULADO: la búsqueda llega por partes (como las tiendas reales)
 * y las fichas se "revisan" con respuestas controladas.
 */
const tv = (id: string, title: string, price: number, host: string, path: string): ProductResult =>
  product({ id, title, price, sourceType: 'firecrawl', category: 'tecnologia', merchant: { id: host.split('.')[1], name: host.includes('falabella') ? 'Falabella' : host.includes('paris') ? 'Paris' : 'Lider', domain: host, isMarketplace: false }, productUrl: `https://${host}${path}` });

const A = tv('a', 'Smart TV 50" Samsung Crystal UHD', 300_000, 'www.falabella.com', '/falabella-cl/product/111/smart-tv-50');
const B = tv('b', 'Smart TV 55" LG UHD', 320_000, 'www.paris.cl', '/smart-tv-55-lg-222222222.html');
const C = tv('c', 'Smart TV 43" TCL', 250_000, 'www.falabella.com', '/falabella-cl/product/333/smart-tv-43');
const D = tv('d', 'Smart TV 50" Hisense 4K', 199_000, 'www.lider.cl', '/ip/smart-tv-50-hisense/00000000004');

function controllableSearch() {
  let ctrl!: ReadableStreamDefaultController<Uint8Array>;
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({ start: (c) => void (ctrl = c) });
  const verifyCalls: string[] = [];
  let searchCalls = 0;
  const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/products/search/stream')) {
      searchCalls++;
      return new Response(stream, { status: 200, headers: { 'content-type': 'application/x-ndjson' } });
    }
    if (url.endsWith('/products/verify-price')) {
      const body = JSON.parse(String(init?.body));
      verifyCalls.push(body.url);
      return Response.json({ url: body.url, status: 'match', pagePrice: body.expectedPrice, pagePrices: [body.expectedPrice], availability: 'in_stock', pageTitle: null, pageModel: null, pageBrand: null, pageSeller: null, pageFound: true, checkedAt: '2026-12-03T12:00:00.000Z', cached: false, message: 'Precio confirmado' });
    }
    return new Response('{}', { status: 404 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return {
    push: (e: SearchStreamEvent) => ctrl.enqueue(enc.encode(`${JSON.stringify(e)}\n`)),
    close: () => ctrl.close(),
    verifyCalls,
    searchCalls: () => searchCalls,
  };
}

const src = (merchantName: string, url: string) => ({ type: 'source' as const, source: { url, merchantName, status: 'ok' as const, reason: null, durationMs: 9_000 }, productCount: 2 });
const done = (products: ProductResult[]): SearchStreamEvent => ({ type: 'done', response: { mode: 'firecrawl', query: 'televisor', builtQuery: null, products, sources: [], warnings: [], fetchedAt: '2026-12-03T12:00:00.000Z', incomplete: false, cached: false, timings: null, scope: 'quick' } });

beforeEach(() => {
  vi.unstubAllGlobals();
  cancelAutoVerify();
  usePreferences.setState({ ...DEFAULT_PREFERENCES });
  useSearch.getState().reset();
  useSearch.setState({ scope: 'quick', pinnedIds: null });
  useAssistant.getState().reset();
  useHealth.setState({ health: { status: 'ok', firecrawlConfigured: true, demoMode: false, limits: { searchLimit: 10, scrapeLimit: 5, scrapeConcurrency: 2, cacheTtlSeconds: 600, autoVerifyTop: 3, quickDeadlineMs: 40_000, extendedDeadlineMs: 80_000 }, time: '' } });
});
afterEach(() => cancelAutoVerify());

describe('Resultados progresivos y recomendación anticipada (Firecrawl simulado)', () => {
  it('revisa las mejores fichas mientras sigue la búsqueda, recomienda sin esperar a Lider y no cambia la lista cuando llega algo mejor', async () => {
    const s = controllableSearch();
    const sent = useAssistant.getState().send('necesito un televisor hasta 400 mil');
    s.push({ type: 'planned', pages: [{ url: 'https://www.falabella.com/s', merchantName: 'Falabella' }, { url: 'https://www.paris.cl/s', merchantName: 'Paris' }, { url: 'https://www.lider.cl/s', merchantName: 'Lider' }] });
    for (const p of [A, B, C]) s.push({ type: 'product', product: p });
    s.push(src('Falabella', 'https://www.falabella.com/s'));
    s.push(src('Paris', 'https://www.paris.cl/s'));

    // Las 3 fichas se revisan con la búsqueda TODAVÍA en curso.
    await waitFor(() => expect(s.verifyCalls).toHaveLength(3), { timeout: 3000 });
    expect(useSearch.getState().status).toBe('loading');
    await sent;
    const msg = useAssistant.getState().messages.at(-1)!.text;
    expect(msg).toMatch(/hasta ahora/);
    expect(msg).toMatch(/Todavía estoy consultando Lider/);
    expect(msg).toMatch(/precio confirmado en la ficha/);
    const pinned = useSearch.getState().pinnedIds!;
    expect(pinned).toHaveLength(3);
    useSearch.getState().select('b');

    // Lider responde después con una opción más conveniente.
    s.push({ type: 'product', product: D });
    s.push(src('Lider', 'https://www.lider.cl/s'));
    s.push(done([A, B, C, D]));
    s.close();
    await waitFor(() => expect(useAssistant.getState().messages.at(-1)!.text).toMatch(/Apareció una alternativa.*Hisense.*Tu lista no cambió/), { timeout: 3000 });
    expect(useSearch.getState().pinnedIds).toEqual(pinned);
    expect(useSearch.getState().selectedId).toBe('b');
    // La lista visible sigue siendo la presentada; la nueva queda disponible después.
    const shown = displayOrder(rankFrom(useSearch.getState()), useSearch.getState().pinnedIds).slice(0, 3).map((r) => r.product.id);
    expect(shown).toEqual(pinned);
    // La alternativa nueva también se revisa, sin repetir fichas ni repetir la búsqueda.
    await waitFor(() => expect(s.verifyCalls).toHaveLength(4), { timeout: 3000 });
    expect(new Set(s.verifyCalls).size).toBe(4);
    expect(s.searchCalls()).toBe(1);
  });

  it('la pantalla marca los resultados como preliminares y ofrece "Ver alternativas actualizadas" sin reemplazar la lista', async () => {
    const s = controllableSearch();
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );
    const sent = useAssistant.getState().send('necesito un televisor hasta 400 mil');
    s.push({ type: 'planned', pages: [{ url: 'https://www.falabella.com/s', merchantName: 'Falabella' }, { url: 'https://www.paris.cl/s', merchantName: 'Paris' }, { url: 'https://www.lider.cl/s', merchantName: 'Lider' }] });
    for (const p of [A, B, C]) s.push({ type: 'product', product: p });
    s.push(src('Falabella', 'https://www.falabella.com/s'));
    s.push(src('Paris', 'https://www.paris.cl/s'));
    await sent;
    expect(await screen.findByRole('heading', { name: /Alternativas recomendadas \(preliminares\)/ })).toBeInTheDocument();
    expect(screen.getByText(/Todavía estoy consultando Lider. Las tarjetas indican/)).toBeInTheDocument();

    s.push({ type: 'product', product: D });
    s.push(src('Lider', 'https://www.lider.cl/s'));
    s.push(done([A, B, C, D]));
    s.close();
    const btn = await screen.findByRole('button', { name: 'Ver alternativas actualizadas' });
    expect(screen.queryByRole('heading', { name: /Smart TV 50" Hisense/ })).not.toBeInTheDocument();
    await userEvent.setup().click(btn);
    expect(await screen.findByRole('heading', { name: /Smart TV 50" Hisense/ })).toBeInTheDocument();
  });
});

describe('Orden mostrado', () => {
  it('una recomendación presentada que resulta agotada en su ficha deja la lista (no se sigue recomendando)', () => {
    const r = rankFrom({ products: [A, B, { ...C, availability: 'out_of_stock' }], criteria: { query: 'televisor', productTerm: 'televisor', budgetMax: null, requiredFeatures: [], preferences: { easyToUse: false, homeDelivery: false, physicalButtons: false, largeText: false, cheap: false }, category: null }, verifications: {} });
    expect(displayOrder(r, ['c', 'a']).map((x) => x.product.id).slice(0, 2)).toEqual(['a', 'b']);
  });
});
