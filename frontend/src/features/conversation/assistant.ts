import { analyzeRisk, formatCLP, type RankedProduct, type RiskAnalysis } from '@pausa/shared';
import { displayOrder, newerThanPinned, rankFrom } from '../recommendations/useRanked';
import { waitFirstRecommendation } from './firstRecommendation';
import { ensureAutoVerify, verificationSummary } from '../verification/autoVerify';
import { create } from 'zustand';
import { useAnnouncer } from '../../store/announcer';
import { useCompare } from '../../store/compare';
import { usePreferences } from '../../store/preferences';
import { useSearch } from '../../store/search';
import { useUi } from '../../store/ui';
import { announce, speak } from '../voice/speech';
import { initialContext, respond, type ConversationContext } from './engine';

export interface ChatMessage {
  id: number;
  role: 'user' | 'pausa';
  text: string;
  risk?: RiskAnalysis;
}

/**
 * Conversación de la sesión actual. No se guarda (ni en LocalStorage ni en el servidor):
 * al recargar la página, se borra.
 */
interface AssistantState {
  messages: ChatMessage[];
  quickReplies: string[];
  ctx: ConversationContext;
  send: (text: string, navigate?: (to: string) => void) => Promise<void>;
  reset: () => void;
}

let nextId = 1;

export function initialVisibleCount(): number {
  return usePreferences.getState().fewerOptions ? 2 : 3;
}

export function currentRanked(): RankedProduct[] {
  return rankFrom(useSearch.getState());
}

/** Orden que ve la persona: las recomendaciones ya presentadas primero (no cambian sin aviso). */
export function displayedRanked(): RankedProduct[] {
  return displayOrder(currentRanked(), useSearch.getState().pinnedIds);
}

function visibleRanked(): RankedProduct[] {
  return displayedRanked().slice(0, useSearch.getState().visibleCount);
}

function joinEs(items: string[]): string {
  return items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}

function priceText(r: RankedProduct): string {
  return r.product.price !== null ? formatCLP(r.product.price) : 'sin precio informado';
}

/** Tiendas que la búsqueda rápida dejó para la ampliada (o que no alcanzaron a responder). */
function deferredStores(): string[] {
  return [...new Set(useSearch.getState().sources.filter((x) => x.deferred).map((x) => x.merchantName))];
}

export const useAssistant = create<AssistantState>()((set, get) => {
  function pausaSays(text: string, extra: Partial<ChatMessage> = {}) {
    set((s) => ({ messages: [...s.messages, { id: nextId++, role: 'pausa', text, ...extra }] }));
    useAnnouncer.getState().say(text);
    announce(text);
  }

  /** Cuando terminan las tiendas que faltaban: informa si apareció algo mejor, sin cambiar la lista. */
  async function followUp(searchId: number, runP: Promise<void>) {
    await runP;
    if (useSearch.getState().searchId !== searchId || useSearch.getState().status === 'error') return;
    await ensureAutoVerify();
    const st = useSearch.getState();
    if (st.searchId !== searchId) return;
    const pinned = st.pinnedIds ?? [];
    const ranked = currentRanked();
    const dropped = pinned.map((id) => ranked.find((x) => x.product.id === id)).filter((x): x is RankedProduct => Boolean(x?.excludedReason));
    const newer = newerThanPinned(ranked, pinned, pinned.length);
    const deferred = deferredStores();
    const parts = [`Terminé de revisar las tiendas.`];
    if (dropped.length) parts.push(`Quité ${dropped.length === 1 ? 'una opción' : `${dropped.length} opciones`} de tu lista: ${dropped[0].excludedReason}`);
    if (newer.length)
      parts.push(
        `Apareció ${newer.length === 1 ? 'una alternativa que podría' : `${newer.length} alternativas que podrían`} convenirte más, por ejemplo ${newer[0].product.title}, ${priceText(newer[0])}, en ${newer[0].product.merchant.name}. Tu lista no cambió: usa «Ver alternativas actualizadas» si quieres verla.`,
      );
    else if (!dropped.length) parts.push('Las opciones que te mostré siguen siendo las más adecuadas.');
    if (deferred.length) parts.push(`No alcancé a consultar ${joinEs(deferred)}; puedes ampliar la búsqueda para incluirlas.`);
    pausaSays(parts.join(' '));
  }

  return {
    messages: [],
    quickReplies: [],
    ctx: initialContext(),
    reset: () => set({ messages: [], quickReplies: [], ctx: initialContext() }),

    send: async (text, navigate) => {
      const clean = text.trim().slice(0, 300);
      if (!clean) return;
      set((s) => ({ messages: [...s.messages, { id: nextId++, role: 'user', text: clean }] }));
      const search = useSearch.getState();
      const ctx: ConversationContext = {
        ...get().ctx,
        visible: visibleRanked(),
        selectedId: search.selectedId,
        budgetMax: search.criteria?.budgetMax ?? get().ctx.budgetMax,
        simpleLanguage: usePreferences.getState().simpleLanguage,
      };
      const r = respond(clean, ctx);
      set({ ctx: { ...ctx, ...r.context }, quickReplies: usePreferences.getState().quickButtons ? r.quickReplies : [] });

      let risk: RiskAnalysis | undefined;
      for (const a of r.actions) if (a.type === 'risk' && a.text) risk = analyzeRisk({ text: a.text });
      if (r.intent === 'security' && !risk) {
        pausaSays(r.reply);
        navigate?.('/comprar-seguro');
        return;
      }
      pausaSays(risk ? `${r.reply} ${risk.summary} ${risk.recommendation}` : r.reply, risk ? { risk } : {});
      if (risk && usePreferences.getState().visualAlerts && risk.level !== 'none_detected') useAnnouncer.getState().raise(`${risk.levelLabel}: ${risk.recommendation}`, 'danger');

      for (const a of r.actions) {
        switch (a.type) {
          case 'search': {
            useSearch.getState().setVisible(initialVisibleCount());
            const runP = useSearch.getState().run({ query: a.query, budgetMax: a.budgetMax, preferences: a.preferences });
            const searchId = useSearch.getState().searchId;
            void ensureAutoVerify();
            // No se espera a todas las tiendas: la primera recomendación sale apenas las mejores fichas están revisadas.
            const outcome = await waitFirstRecommendation(searchId);
            if (outcome === 'superseded') break;
            let st = useSearch.getState();
            if (outcome === 'error' || st.status === 'error') {
              pausaSays(st.error?.demoAvailable ? `${st.error.message} Si quieres, puedes probar el modo demostración con productos ficticios.` : st.error?.message ?? 'Ocurrió un problema con la búsqueda.');
              set({ quickReplies: [] });
              break;
            }
            if (currentRanked().length === 0 && st.status === 'loading') {
              await runP;
              st = useSearch.getState();
              if (st.searchId !== searchId) break;
            }
            const ranked = currentRanked();
            if (ranked.length === 0) {
              pausaSays(`No encontré productos para “${st.criteria?.productTerm ?? a.query}”. Prueba con otras palabras o elige una categoría.`);
              break;
            }
            const loading = st.status === 'loading';
            const recommendable = ranked.filter((x) => !x.excludedReason);
            const k = Math.min(st.visibleCount, ranked.length);
            const real = ranked.some((x) => x.product.sourceType === 'firecrawl');
            const budgetText = st.criteria?.budgetMax ? ` ${recommendable.length} dentro de tu presupuesto de ${formatCLP(st.criteria.budgetMax)}.` : '';
            const intro = `${loading ? 'Llevo' : 'Encontré'} ${ranked.length} ${ranked.length === 1 ? 'opción' : 'opciones'}${st.mode === 'demo' ? ' de demostración' : ''}.${budgetText}`;
            const verified = real ? verificationSummary(ranked) : null;
            const pending = st.progress.filter((p) => p.state === 'pending').map((p) => p.merchantName);
            const first = ranked[0];
            // Lo presentado queda fijo: si después llega algo mejor, se ofrece sin reemplazarlo.
            useSearch.getState().setPinned(ranked.slice(0, k).map((x) => x.product.id));
            const deferred = !loading ? deferredStores() : [];
            pausaSays(
              `${intro} Te muestro ${k === 1 ? 'la más adecuada' : `las ${k} más adecuadas`}${loading ? ' hasta ahora' : ''}. ${verified ? `${verified} ` : ''}` +
                (loading && pending.length ? `Todavía estoy consultando ${joinEs(pending)}: si aparece una opción mejor, te aviso sin cambiar lo que elijas. ` : '') +
                `La opción 1 es ${first.product.title}, ${priceText(first)}, en ${first.product.merchant.name}. ${first.explanation}` +
                (deferred.length ? ` No consulté ${joinEs(deferred)}, que tardan más; puedes ampliar la búsqueda para incluirlas.` : ''),
            );
            if (usePreferences.getState().quickButtons) set({ quickReplies: ['¿Cuál es más económica?', '¿Cuál es más fácil de usar?', 'Quiero la primera', 'Mostrar más alternativas'] });
            if (loading) void followUp(searchId, runP);
            break;
          }
          case 'set_budget':
            useSearch.getState().setBudget(a.budgetMax);
            break;
          case 'select':
            useSearch.getState().select(a.productId);
            set((s) => ({ ctx: { ...s.ctx, selectedId: a.productId } }));
            break;
          case 'compare': {
            const products = useSearch.getState().products.filter((p) => a.productIds.includes(p.id));
            useCompare.getState().setItems(products);
            navigate?.('/comparar');
            break;
          }
          case 'show_more':
            useSearch.getState().showMore(initialVisibleCount());
            break;
          case 'start_guide': {
            const p = useSearch.getState().products.find((x) => x.id === a.productId);
            if (p) useUi.getState().openBuy(p);
            break;
          }
          case 'read_options':
            speak(r.reply);
            break;
          default:
            break;
        }
      }
    },
  };
});
