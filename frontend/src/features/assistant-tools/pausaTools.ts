import {
  analyzeRisk,
  describeProductPlain,
  explainDifferences,
  formatCLP,
  groupFor,
  toAssistantProduct,
  ToolParams,
  type AssistantProduct,
  type ToolName,
  type ToolResult,
} from '@pausa/shared';
import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { ApiRequestError, verifyPrice } from '../../services/api';
import { useAnnouncer } from '../../store/announcer';
import { useCompare } from '../../store/compare';
import { PROFILES, usePreferences } from '../../store/preferences';
import { useSearch } from '../../store/search';
import { useUi } from '../../store/ui';
import { currentRanked, displayedRanked } from '../conversation/assistant';
import { useVitrinaCart, vitrinaTotals } from '../vitrina/cart';

/**
 * Implementación de las herramientas del contrato (`@pausa/shared` → assistant/tools.ts)
 * sobre el estado REAL de la aplicación. Es el punto de integración para un agente de voz
 * (por ejemplo, las Client Tools de ElevenLabs): el agente llama estas funciones y recibe
 * solo datos de las tiendas o errores verificables.
 */

const ROUTES: Record<string, string> = {
  inicio: '/',
  explorar: '/explorar',
  comparar: '/comparar',
  'comprar-seguro': '/comprar-seguro',
  accesibilidad: '/accesibilidad',
  guia: '/guia',
  vitrina: '/vitrina',
  'vitrina-carro': '/vitrina/carro',
};

const ok = <T>(data: T): ToolResult<T> => ({ ok: true, data });
const fail = (code: string, message: string): ToolResult<never> => ({ ok: false, error: { code, message } });

function visible(): AssistantProduct[] {
  const n = useSearch.getState().visibleCount || 3;
  // Mismo orden que ve la persona (las recomendaciones presentadas no cambian sin aviso).
  return displayedRanked().slice(0, n).map((r, i) => toAssistantProduct(r, i + 1));
}

function findProduct(id: string) {
  return useSearch.getState().products.find((p) => p.id === id) ?? null;
}

function searchSummary() {
  const s = useSearch.getState();
  const ranked = currentRanked();
  return {
    status: s.status,
    mode: s.mode,
    fictional: s.mode === 'demo',
    totalFound: s.products.length,
    incomplete: s.incomplete,
    storesChecked: s.progress.filter((p) => p.state !== 'pending').length,
    storesTotal: s.progress.length,
    stores: s.progress.map((p) => ({ store: p.merchantName, state: p.state, products: p.productCount, reason: p.reason })),
    warnings: s.warnings.map((w) => w.message),
    /** Revisión automática de las fichas: con status 'running', esperar antes de la recomendación final. */
    verification: { status: s.autoVerify.status, checked: s.autoVerify.checked, planned: s.autoVerify.planned },
    alternatives: visible(),
    differences: explainDifferences(ranked, Math.min(3, s.visibleCount || 3)),
  };
}

type Handlers = { [N in ToolName]: (input: unknown) => Promise<ToolResult> };

export function createPausaTools(navigate: (to: string) => void): Handlers {
  const handlers: { [N in ToolName]: (input: never) => Promise<ToolResult> } = {
    async searchProducts({ query, maxPrice }: { query: string; maxPrice?: number | null }) {
      navigate('/');
      useSearch.getState().setVisible(usePreferences.getState().fewerOptions ? 2 : 3);
      await useSearch.getState().run({ query, budgetMax: maxPrice ?? undefined });
      const s = useSearch.getState();
      if (s.status === 'error') return fail(s.error?.code ?? 'search_error', s.error?.message ?? 'No se pudo completar la búsqueda.');
      return ok(searchSummary());
    },
    async filterProducts({ maxPrice }: { category?: string | null; maxPrice?: number | null }) {
      if (!useSearch.getState().criteria) return fail('no_results', 'Todavía no hay una búsqueda. Usa searchProducts primero.');
      if (maxPrice !== undefined) useSearch.getState().setBudget(maxPrice ?? null);
      return ok(searchSummary());
    },
    async getSearchStatus() {
      return ok(searchSummary());
    },
    async showMoreOptions() {
      if (!useSearch.getState().products.length) return fail('no_results', 'No hay resultados todavía.');
      useSearch.getState().showMore(3);
      return ok(searchSummary());
    },
    async compareProducts({ productIds }: { productIds: string[] }) {
      const ranked = currentRanked();
      const chosen = productIds.map((id) => ranked.find((r) => r.product.id === id)).filter((r) => r !== undefined);
      if (chosen.length < 2) return fail('not_found', 'Necesito al menos dos productos de los resultados actuales.');
      useCompare.getState().setItems(chosen.map((r) => r.product));
      navigate('/comparar');
      return ok({ products: chosen.map((r) => toAssistantProduct(r, ranked.indexOf(r) + 1)), differences: explainDifferences(chosen, chosen.length) });
    },
    async getProductDetails({ productId }: { productId: string }) {
      const p = findProduct(productId);
      if (!p) return fail('not_found', 'Ese producto no está en los resultados actuales.');
      const r = currentRanked().find((x) => x.product.id === productId)!;
      return ok({ product: toAssistantProduct(r, displayedRanked().findIndex((x) => x.product.id === productId) + 1), features: p.features.slice(0, 10), accessibilityFeatures: p.accessibilityFeatures, plain: describeProductPlain(p), priceCheck: useSearch.getState().priceChecks[productId] ?? null });
    },
    async getSameProductOffers({ productId }: { productId: string }) {
      const products = useSearch.getState().products;
      if (!findProduct(productId)) return fail('not_found', 'Ese producto no está en los resultados actuales.');
      const g = groupFor(products, productId);
      if (!g) return ok({ offers: [], message: 'No encontré el mismo producto en otras tiendas de estos resultados.' });
      return ok({
        basis: g.basis,
        unverified: g.unverified,
        offers: g.offers.map((o) => ({ id: o.id, store: o.merchant.name, priceText: o.price !== null ? formatCLP(o.price) : 'precio no informado por la tienda' })),
        message: g.minPrice !== null && g.maxPrice !== null && g.maxPrice > g.minPrice ? `Entre tiendas hay una diferencia de ${formatCLP(g.maxPrice - g.minPrice)}.` : 'El precio es el mismo en las tiendas que lo informan.',
      });
    },
    async confirmPrice({ productId }: { productId: string }) {
      const p = findProduct(productId);
      if (!p) return fail('not_found', 'Ese producto no está en los resultados actuales.');
      if (p.sourceType === 'demo') return fail('demo_mode', 'Es un producto ficticio de demostración: no hay una ficha real que confirmar.');
      if (!p.productUrl) return fail('no_url', 'La tienda no entregó un enlace a la ficha.');
      try {
        const r = await verifyPrice(p.productUrl, p.price);
        useSearch.getState().applyPriceCheck(p.id, r);
        return ok(r);
      } catch (e) {
        return fail(e instanceof ApiRequestError ? e.code : 'error', e instanceof Error ? e.message : 'No se pudo confirmar el precio.');
      }
    },
    async startPurchaseGuide({ productId }: { productId: string }) {
      const p = findProduct(productId);
      if (!p) return fail('not_found', 'Ese producto no está en los resultados actuales.');
      useSearch.getState().select(productId);
      useUi.getState().openBuy(p);
      return ok({ message: 'Abrí la ventana "Comprar con ayuda de PAUSA". La persona debe presionar "Activar mi asistente" y luego "Abrir tienda". PAUSA no puede ver ni controlar la página de la tienda.' });
    },
    async addToCart({ productId, quantity }: { productId: string; quantity: number }) {
      const p = findProduct(productId);
      if (!p) return fail('not_found', 'Ese producto no está en los resultados actuales.');
      if (p.sourceType !== 'demo') return fail('external_cart', `PAUSA no puede ver ni controlar el carrito de ${p.merchant.name}. Puedo guiar paso a paso con startPurchaseGuide.`);
      const cart = useVitrinaCart.getState();
      cart.add(p);
      cart.setQty(p.id, quantity);
      return ok({ message: `Agregado al carro de VITRINA+ (tienda de práctica, ficticia): ${quantity} × ${p.title}.` });
    },
    async removeFromCart({ productId }: { productId: string }) {
      if (!useVitrinaCart.getState().items.some((i) => i.product.id === productId)) return fail('not_in_cart', 'Ese producto no está en el carro de VITRINA+.');
      useVitrinaCart.getState().remove(productId);
      return ok({ message: 'Eliminado del carro de VITRINA+.' });
    },
    async getCartSummary() {
      const items = useVitrinaCart.getState().items;
      // Mismo cálculo que la pantalla del carro (con despacho a domicilio).
      const t = vitrinaTotals(items, 'home');
      return ok({
        store: 'VITRINA+ (tienda de práctica, ficticia)',
        items: items.map((i) => ({ id: i.product.id, title: i.product.title, quantity: i.qty, priceText: formatCLP(i.product.price) })),
        subtotalText: t.unknownPrice ? 'no se puede calcular: hay un precio no informado' : formatCLP(t.subtotal),
        shippingText: `${formatCLP(t.shipping)} (despacho a domicilio de la tienda de práctica; retiro en tienda: $0)`,
        totalText: t.unknownPrice ? 'no se puede calcular con certeza' : formatCLP(t.total),
      });
    },
    async navigateTo({ page }: { page: string }) {
      navigate(ROUTES[page]);
      return ok({ page });
    },
    async getPageContext() {
      const s = useSearch.getState();
      return ok({ path: window.location.pathname, hasResults: s.products.length > 0, selectedId: s.selectedId, mode: s.mode, buyDialogOpen: Boolean(useUi.getState().buy) });
    },
    async enableAccessibleMode({ enabled }: { enabled: boolean }) {
      const prefs = usePreferences.getState();
      if (enabled) prefs.applyProfile('see');
      else prefs.set({ fontScale: 1, highContrast: false, largeButtons: false, readableFont: false });
      return ok({ enabled, applied: enabled ? PROFILES.find((p) => p.id === 'see')!.description : 'Vista estándar' });
    },
    async analyzeFraudRisk({ message }: { message: string }) {
      const r = analyzeRisk({ text: message });
      return ok({ level: r.level, levelLabel: r.levelLabel, summary: r.summary, recommendation: r.recommendation, signals: r.signals.map((x) => x.label) });
    },
    async showFraudAlert({ reason, recommendation }: { reason: string; recommendation: string }) {
      useAnnouncer.getState().raise(`${reason} ${recommendation}`, 'danger');
      return ok({ shown: true });
    },
    async startLearning() {
      navigate('/comprar-seguro');
      return ok({ page: 'comprar-seguro' });
    },
  };

  const validated = {} as Handlers;
  for (const name of Object.keys(ToolParams) as ToolName[]) {
    validated[name] = async (input: unknown) => {
      const parsed = ToolParams[name].safeParse(input ?? {});
      if (!parsed.success) return fail('invalid_params', `Parámetros inválidos para ${name}.`);
      try {
        return await (handlers[name] as (i: unknown) => Promise<ToolResult>)(parsed.data);
      } catch {
        return fail('tool_error', `La herramienta ${name} no pudo completarse.`);
      }
    };
  }
  return validated;
}

/**
 * Para el componente de voz: `const tools = usePausaTools();` y luego, por ejemplo,
 * `useConversation({ clientTools: { searchProducts: async (p) => JSON.stringify(await tools.searchProducts(p)) } })`.
 */
export function usePausaTools(): Handlers {
  const navigate = useNavigate();
  return useMemo(() => createPausaTools((to) => void navigate(to)), [navigate]);
}
