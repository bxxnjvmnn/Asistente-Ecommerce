import { analyzeRisk, formatCLP, type RankedProduct, type RiskAnalysis } from '@pausa/shared';
import { rankFrom } from '../recommendations/useRanked';
import { ensureAutoVerify, verificationSummary } from '../verification/autoVerify';
import { useHealth } from '../../store/health';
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

function visibleRanked(): RankedProduct[] {
  return currentRanked().slice(0, useSearch.getState().visibleCount);
}

export const useAssistant = create<AssistantState>()((set, get) => {
  function pausaSays(text: string, extra: Partial<ChatMessage> = {}) {
    set((s) => ({ messages: [...s.messages, { id: nextId++, role: 'pausa', text, ...extra }] }));
    useAnnouncer.getState().say(text);
    announce(text);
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
            await useSearch.getState().run({ query: a.query, budgetMax: a.budgetMax, preferences: a.preferences });
            const st = useSearch.getState();
            if (st.status === 'error') {
              pausaSays(st.error?.demoAvailable ? `${st.error.message} Si quieres, puedes probar el modo demostración con productos ficticios.` : st.error?.message ?? 'Ocurrió un problema con la búsqueda.');
              set({ quickReplies: [] });
              break;
            }
            const ranked = currentRanked();
            if (ranked.length === 0) {
              pausaSays(`No encontré productos para “${st.criteria?.productTerm ?? a.query}”. Prueba con otras palabras o elige una categoría.`);
              break;
            }
            const recommendable = ranked.filter((x) => !x.excludedReason);
            const k = Math.min(st.visibleCount, ranked.length);
            const budgetText = st.criteria?.budgetMax ? ` ${recommendable.length} dentro de tu presupuesto de ${formatCLP(st.criteria.budgetMax)}.` : '';
            const willVerify = st.mode === 'firecrawl' && (useHealth.getState().health?.limits.autoVerifyTop ?? 0) > 0;
            const intro = `Encontré ${ranked.length} ${ranked.length === 1 ? 'opción' : 'opciones'}${st.mode === 'demo' ? ' de demostración' : ''}.${budgetText}`;
            if (willVerify) {
              // Primero se revisan las fichas de las mejores alternativas; los resultados ya están a la vista.
              pausaSays(`${intro} Antes de recomendarte, estoy revisando en la ficha de cada tienda el precio y el stock de las ${Math.min(k, 3)} mejores opciones.`);
              await ensureAutoVerify();
              if (useSearch.getState().criteria?.query !== st.criteria?.query) break;
            }
            const final = currentRanked();
            const first = final[0];
            const verified = willVerify ? verificationSummary(final) : null;
            pausaSays(
              `${willVerify ? '' : `${intro} `}Te muestro ${k === 1 ? 'la más adecuada' : `las ${k} más adecuadas`}. ${verified ? `${verified} ` : ''}La opción 1 es ${first.product.title}, ${first.product.price !== null ? formatCLP(first.product.price) : 'sin precio informado'}, en ${first.product.merchant.name}. ${first.explanation}`,
            );
            if (usePreferences.getState().quickButtons) set({ quickReplies: ['¿Cuál es más económica?', '¿Cuál es más fácil de usar?', 'Quiero la primera', 'Mostrar más alternativas'] });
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
