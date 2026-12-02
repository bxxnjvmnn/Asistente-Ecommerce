import { parseQuery, type ParsedQuery, type ProductResult, type SearchResponse, type SearchSource, type SearchWarning } from '@pausa/shared';
import { create } from 'zustand';
import { ApiRequestError, searchProducts } from '../services/api';

export type SearchStatus = 'idle' | 'loading' | 'done' | 'error';

export interface ActiveCriteria {
  query: string;
  productTerm: string;
  budgetMax: number | null;
  requiredFeatures: string[];
  preferences: ParsedQuery['preferences'];
  category: string | null;
}

interface SearchState {
  status: SearchStatus;
  statusMessage: string;
  criteria: ActiveCriteria | null;
  products: ProductResult[];
  mode: 'firecrawl' | 'demo' | null;
  warnings: SearchWarning[];
  sources: SearchSource[];
  incomplete: boolean;
  fetchedAt: string | null;
  cached: boolean;
  error: { code: string; message: string; demoAvailable: boolean } | null;
  /** Cuántas alternativas se muestran en modo asistido (se amplía con "Mostrar más"). */
  visibleCount: number;
  selectedId: string | null;
  controller: AbortController | null;

  run: (input: { query: string; budgetMax?: number | null; preferences?: Partial<ParsedQuery['preferences']>; demo?: boolean; category?: string | null }) => Promise<void>;
  cancel: () => void;
  /** Cambia el presupuesto sin volver a consultar Firecrawl. */
  setBudget: (budgetMax: number | null) => void;
  setPreference: (key: keyof ParsedQuery['preferences'], value: boolean) => void;
  showMore: (step?: number) => void;
  setVisible: (n: number) => void;
  select: (id: string | null) => void;
  reset: () => void;
}

const initial = {
  status: 'idle' as SearchStatus,
  statusMessage: '',
  criteria: null,
  products: [],
  mode: null,
  warnings: [],
  sources: [],
  incomplete: false,
  fetchedAt: null,
  cached: false,
  error: null,
  visibleCount: 3,
  selectedId: null,
  controller: null,
};

export const useSearch = create<SearchState>()((set, get) => ({
  ...initial,

  run: async ({ query, budgetMax, preferences, demo, category }) => {
    // Cancela la búsqueda anterior si sigue en curso (búsquedas obsoletas).
    get().controller?.abort();
    const controller = new AbortController();
    const parsed = parseQuery(query);
    const criteria: ActiveCriteria = {
      query,
      productTerm: parsed.productTerm || query,
      budgetMax: budgetMax !== undefined ? budgetMax : parsed.budgetMax,
      requiredFeatures: parsed.requiredFeatures,
      preferences: { ...parsed.preferences, ...preferences },
      category: category ?? parsed.category,
    };
    set({ ...initial, status: 'loading', statusMessage: 'Estoy buscando productos en diferentes tiendas', criteria, controller, visibleCount: get().visibleCount || 3 });

    try {
      const response: SearchResponse = await searchProducts(
        { query, budgetMax: criteria.budgetMax, category: criteria.category, requiredFeatures: criteria.requiredFeatures, preferences: criteria.preferences, demo },
        (e) => {
          if (get().controller !== controller) return;
          if (e.type === 'status') set({ statusMessage: e.message });
          if (e.type === 'product') set((s) => ({ products: s.products.some((p) => p.id === e.product.id) ? s.products : [...s.products, e.product] }));
        },
        controller.signal,
      );
      if (get().controller !== controller) return;
      set({
        status: 'done',
        products: response.products,
        mode: response.mode,
        warnings: response.warnings,
        sources: response.sources,
        incomplete: response.incomplete,
        fetchedAt: response.fetchedAt,
        cached: response.cached,
        statusMessage: response.products.length ? 'Ya encontré algunas opciones' : 'No encontré productos para esa búsqueda',
        controller: null,
      });
    } catch (err) {
      if (controller.signal.aborted) return;
      const e = err instanceof ApiRequestError ? err : new ApiRequestError('unknown', 'Ocurrió un problema con la búsqueda.', true);
      set({ status: 'error', error: { code: e.code, message: e.message, demoAvailable: e.demoAvailable }, statusMessage: e.message, controller: null });
    }
  },

  cancel: () => {
    get().controller?.abort();
    set({ status: get().products.length ? 'done' : 'idle', controller: null, statusMessage: 'Búsqueda detenida' });
  },

  setBudget: (budgetMax) => set((s) => (s.criteria ? { criteria: { ...s.criteria, budgetMax } } : {})),
  setPreference: (key, value) => set((s) => (s.criteria ? { criteria: { ...s.criteria, preferences: { ...s.criteria.preferences, [key]: value } } } : {})),
  showMore: (step = 3) => set((s) => ({ visibleCount: s.visibleCount + step })),
  setVisible: (n) => set({ visibleCount: n }),
  select: (id) => set({ selectedId: id }),
  reset: () => {
    get().controller?.abort();
    set({ ...initial });
  },
}));
