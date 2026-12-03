import { assessPriceCheck, parseQuery, type ParsedQuery, type PriceCheckResponse, type ProductResult, type ProductVerification, type SearchResponse, type SearchSource, type SearchWarning } from '@pausa/shared';
import { create } from 'zustand';
import { ApiRequestError, searchProducts } from '../services/api';

export type SearchStatus = 'idle' | 'loading' | 'done' | 'error';

/** Estado real de cada página de tienda durante la búsqueda (sin porcentajes estimados). */
export interface StoreProgress {
  url: string;
  merchantName: string;
  state: 'pending' | 'ok' | 'failed' | 'skipped';
  reason: string | null;
  productCount: number;
  /** Segundos reales que tardó la tienda (cuando terminó). */
  durationMs: number | null;
}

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
  /** Tiendas en revisión y su resultado, a medida que terminan. */
  progress: StoreProgress[];
  /** Confirmaciones de precio en la ficha, por id de producto. */
  priceChecks: Record<string, PriceCheckResponse>;
  /** Evaluación de cada ficha revisada (nombre, modelo, variante, precios, stock, vendedor, enlace). */
  verifications: Record<string, ProductVerification>;
  /** Fichas que se están revisando ahora. */
  verifying: Record<string, true>;
  /** Estado de la verificación automática de las mejores alternativas. */
  autoVerify: { status: 'idle' | 'running' | 'done'; checked: number; planned: number };
  /** Tiempos reales de la última búsqueda (ms). */
  timings: SearchResponse['timings'];
  incomplete: boolean;
  fetchedAt: string | null;
  cached: boolean;
  error: { code: string; message: string; demoAvailable: boolean } | null;
  /** Cuántas alternativas se muestran en modo asistido (se amplía con "Mostrar más"). */
  visibleCount: number;
  selectedId: string | null;
  controller: AbortController | null;
  /** Fuente elegida por la persona: catálogo ficticio aunque la búsqueda real esté disponible. */
  preferDemo: boolean;
  setPreferDemo: (v: boolean) => void;

  run: (input: { query: string; budgetMax?: number | null; preferences?: Partial<ParsedQuery['preferences']>; demo?: boolean; category?: string | null }) => Promise<void>;
  cancel: () => void;
  /** Cambia el presupuesto sin volver a consultar Firecrawl. */
  setBudget: (budgetMax: number | null) => void;
  setPreference: (key: keyof ParsedQuery['preferences'], value: boolean) => void;
  showMore: (step?: number) => void;
  setVisible: (n: number) => void;
  select: (id: string | null) => void;
  /** Aplica una confirmación de precio: si la ficha publica un único precio distinto, ese pasa a ser el precio. */
  applyPriceCheck: (id: string, check: PriceCheckResponse) => void;
  /** Registra que una ficha no se pudo revisar (sin tocar los datos del producto). */
  markPending: (id: string, detail: string) => void;
  setVerifying: (id: string, on: boolean) => void;
  setAutoVerify: (v: SearchState['autoVerify']) => void;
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
  progress: [] as StoreProgress[],
  priceChecks: {} as Record<string, PriceCheckResponse>,
  verifications: {} as Record<string, ProductVerification>,
  verifying: {} as Record<string, true>,
  autoVerify: { status: 'idle' as const, checked: 0, planned: 0 },
  timings: null as SearchResponse['timings'],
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

  preferDemo: false,
  setPreferDemo: (preferDemo) => set({ preferDemo }),

  run: async ({ query, budgetMax, preferences, demo: demoArg, category }) => {
    const demo = demoArg ?? (get().preferDemo || undefined);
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
          if (e.type === 'planned') set({ progress: e.pages.map((pg) => ({ ...pg, state: 'pending', reason: null, productCount: 0, durationMs: null })) });
          if (e.type === 'source')
            set((s) => ({
              progress: s.progress.map((pg) => (pg.url === e.source.url ? { ...pg, state: e.source.status, reason: e.source.reason, productCount: e.productCount, durationMs: e.source.durationMs ?? null } : pg)),
            }));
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
        timings: response.timings ?? null,
        statusMessage: response.products.length ? 'Ya encontré algunas opciones' : 'No encontré productos para esa búsqueda',
        controller: null,
      });
    } catch (err) {
      if (controller.signal.aborted) return;
      const e = err instanceof ApiRequestError ? err : new ApiRequestError('unknown', 'Ocurrió un problema con la búsqueda.', true);
      // Lo que ya llegó es válido: se conserva aunque la búsqueda no haya terminado.
      if (get().products.length > 0) {
        set((s) => ({
          status: 'done',
          incomplete: true,
          warnings: [...s.warnings, { code: 'partial', message: `${e.message} Te muestro los ${s.products.length} productos que alcancé a revisar.` }],
          progress: s.progress.map((pg) => (pg.state === 'pending' ? { ...pg, state: 'failed', reason: 'La búsqueda se interrumpió antes de revisar esta tienda' } : pg)),
          statusMessage: 'Búsqueda incompleta: te muestro lo que alcancé a revisar',
          controller: null,
        }));
        return;
      }
      set({ status: 'error', error: { code: e.code, message: e.message, demoAvailable: e.demoAvailable }, statusMessage: e.message, controller: null });
    }
  },

  cancel: () => {
    get().controller?.abort();
    set((s) => ({
      status: s.products.length ? 'done' : 'idle',
      controller: null,
      statusMessage: 'Búsqueda detenida',
      incomplete: s.progress.some((pg) => pg.state === 'pending') || s.incomplete,
      progress: s.progress.map((pg) => (pg.state === 'pending' ? { ...pg, state: 'skipped', reason: 'Detuviste la búsqueda antes de revisar esta tienda' } : pg)),
    }));
  },

  setBudget: (budgetMax) => set((s) => (s.criteria ? { criteria: { ...s.criteria, budgetMax } } : {})),
  setPreference: (key, value) => set((s) => (s.criteria ? { criteria: { ...s.criteria, preferences: { ...s.criteria.preferences, [key]: value } } } : {})),
  showMore: (step = 3) => set((s) => ({ visibleCount: s.visibleCount + step })),
  setVisible: (n) => set({ visibleCount: n }),
  select: (id) => set({ selectedId: id }),
  applyPriceCheck: (id, check) =>
    set((s) => ({
      priceChecks: { ...s.priceChecks, [id]: check },
      // Se evalúa contra lo que PAUSA mostró antes de aplicar la ficha.
      verifications: (() => {
        const listing = s.products.find((p) => p.id === id);
        return listing ? { ...s.verifications, [id]: assessPriceCheck(listing, check) } : s.verifications;
      })(),
      products: s.products.map((p) => {
        if (p.id !== id) return p;
        const price = check.status === 'different' && check.pagePrice !== null ? check.pagePrice : p.price;
        return {
          ...p,
          price,
          originalPrice: p.originalPrice !== null && price !== null && p.originalPrice <= price ? null : p.originalPrice,
          availability: check.availability !== 'unknown' ? check.availability : p.availability,
          priceHistory: [...p.priceHistory, { price: check.pagePrice, observedAt: check.checkedAt, sourceType: 'firecrawl' as const }].slice(-20),
        };
      }),
    })),
  markPending: (id, detail) =>
    set((s) => ({
      verifications: {
        ...s.verifications,
        [id]: {
          state: 'pending',
          label: 'Pendiente de confirmación',
          detail,
          checkedAt: new Date().toISOString(),
          pagePrice: null,
          checks: { name: 'unknown', model: 'unknown', variant: 'unknown', price: 'unknown', conditionalPrice: 'unknown', availability: 'unknown', seller: 'unknown', link: 'unknown' },
        },
      },
    })),
  setVerifying: (id, on) =>
    set((s) => {
      const v = { ...s.verifying };
      if (on) v[id] = true;
      else delete v[id];
      return { verifying: v };
    }),
  setAutoVerify: (autoVerify) => set({ autoVerify }),
  reset: () => {
    get().controller?.abort();
    set({ ...initial });
  },
}));
