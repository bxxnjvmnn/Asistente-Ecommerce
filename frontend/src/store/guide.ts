import type { ProductResult, RetailGuide } from '@pausa/shared';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type GuidePanelView = 'step' | 'help' | 'situations' | 'safety' | 'ask';

interface GuideState {
  active: boolean;
  product: ProductResult | null;
  guide: RetailGuide | null;
  specific: boolean;
  stepIndex: number;
  view: GuidePanelView;
  /** Cuántas veces pidió ayuda en este paso (para escalar la ayuda). */
  helpCount: number;
  situationId: string | null;
  storeOpened: boolean;
  finished: boolean;
  /** Último mensaje de PAUSA en la guía (para "Repetir" y para lectores de pantalla). */
  lastMessage: string;

  start: (product: ProductResult, guide: RetailGuide, specific: boolean) => void;
  next: () => void;
  back: () => void;
  setView: (v: GuidePanelView) => void;
  askHelp: () => void;
  chooseSituation: (id: string | null) => void;
  markStoreOpened: () => void;
  setMessage: (m: string) => void;
  finish: () => void;
  end: () => void;
}

/**
 * Estado de la guía de compra. Se guarda en sessionStorage (solo esta pestaña) para
 * conservar la etapa si el usuario recarga o vuelve desde la tienda. No contiene datos personales.
 */
export const useGuide = create<GuideState>()(
  persist(
    (set, get) => ({
      active: false,
      product: null,
      guide: null,
      specific: false,
      stepIndex: 0,
      view: 'step',
      helpCount: 0,
      situationId: null,
      storeOpened: false,
      finished: false,
      lastMessage: '',

      start: (product, guide, specific) =>
        set({ active: true, product, guide, specific, stepIndex: 0, view: 'step', helpCount: 0, situationId: null, storeOpened: false, finished: false, lastMessage: guide.steps[0]?.instruction ?? '' }),
      next: () => {
        const { guide, stepIndex } = get();
        if (!guide) return;
        if (stepIndex >= guide.steps.length - 1) {
          set({ finished: true, view: 'step', lastMessage: 'Terminaste la guía. Revisa que tengas tu número de pedido.' });
          return;
        }
        const i = stepIndex + 1;
        set({ stepIndex: i, view: 'step', helpCount: 0, situationId: null, lastMessage: guide.steps[i].instruction });
      },
      back: () => {
        const { guide, stepIndex, finished } = get();
        if (!guide) return;
        if (finished) return set({ finished: false, view: 'step' });
        const i = Math.max(0, stepIndex - 1);
        set({ stepIndex: i, view: 'step', helpCount: 0, situationId: null, lastMessage: guide.steps[i].instruction });
      },
      setView: (view) => set({ view }),
      askHelp: () => set((s) => ({ view: 'help', helpCount: s.helpCount + 1 })),
      chooseSituation: (situationId) => set({ situationId, view: 'situations' }),
      markStoreOpened: () => set({ storeOpened: true }),
      setMessage: (lastMessage) => set({ lastMessage }),
      finish: () => set({ finished: true }),
      end: () => set({ active: false, product: null, guide: null, stepIndex: 0, view: 'step', finished: false, storeOpened: false, lastMessage: '' }),
    }),
    {
      name: 'pausa-guide',
      storage: createJSONStorage(() => sessionStorage),
      partialize: (s) => ({ active: s.active, product: s.product, guide: s.guide, specific: s.specific, stepIndex: s.stepIndex, storeOpened: s.storeOpened, finished: s.finished }),
    },
  ),
);

export function currentStep() {
  const { guide, stepIndex } = useGuide.getState();
  return guide?.steps[stepIndex] ?? null;
}
