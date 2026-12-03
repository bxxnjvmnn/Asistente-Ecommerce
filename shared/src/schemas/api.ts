import { z } from 'zod';
import { ProductResultSchema } from './product';

export const MAX_QUERY_LENGTH = 200;

export const SearchPreferencesSchema = z.object({
  easyToUse: z.boolean().optional(),
  homeDelivery: z.boolean().optional(),
  physicalButtons: z.boolean().optional(),
  largeText: z.boolean().optional(),
  cheap: z.boolean().optional(),
});
export type SearchPreferences = z.infer<typeof SearchPreferencesSchema>;

export const SearchRequestSchema = z.object({
  query: z.string().trim().min(2).max(MAX_QUERY_LENGTH),
  budgetMax: z.number().int().positive().max(100_000_000).nullable().optional(),
  category: z.string().max(60).nullable().optional(),
  preferences: SearchPreferencesSchema.optional(),
  requiredFeatures: z.array(z.string().max(60)).max(10).optional(),
  /** Fuerza el catálogo demostrativo (el usuario lo aceptó o el equipo lo activó). */
  demo: z.boolean().optional(),
  /**
   * quick (por defecto): tiendas que suelen responder rápido y límite de tiempo corto.
   * extended: también las tiendas lentas (Lider, Hites…), con más tiempo.
   */
  scope: z.enum(['quick', 'extended']).optional(),
});
export type SearchScope = 'quick' | 'extended';
export type SearchRequest = z.infer<typeof SearchRequestSchema>;

export const SearchWarningSchema = z.object({
  code: z.string(),
  message: z.string(),
});
export type SearchWarning = z.infer<typeof SearchWarningSchema>;

export const SearchSourceSchema = z.object({
  url: z.string(),
  merchantName: z.string(),
  status: z.enum(['ok', 'failed', 'skipped']),
  reason: z.string().nullable(),
  /** Tiempo real que tardó esta página (ms); null si no se pidió. */
  durationMs: z.number().nullable().default(null),
  /** Tienda dejada para la búsqueda ampliada (no se consultó en la rápida). */
  deferred: z.boolean().optional(),
});
export type SearchSource = z.infer<typeof SearchSourceSchema>;

export const SearchModeSchema = z.enum(['firecrawl', 'demo']);
export type SearchMode = z.infer<typeof SearchModeSchema>;

export const SearchResponseSchema = z.object({
  mode: SearchModeSchema,
  query: z.string(),
  builtQuery: z.string().nullable(),
  products: z.array(ProductResultSchema),
  sources: z.array(SearchSourceSchema),
  warnings: z.array(SearchWarningSchema),
  fetchedAt: z.string(),
  incomplete: z.boolean(),
  cached: z.boolean(),
  /** Tiempos reales de la búsqueda (ms). null en caché o demostración. */
  timings: z
    .object({ searchMs: z.number().nullable(), firstProductMs: z.number().nullable(), totalMs: z.number(), deadlineHit: z.boolean().optional() })
    .nullable()
    .default(null),
  scope: z.enum(['quick', 'extended']).optional(),
});
export type SearchResponse = z.infer<typeof SearchResponseSchema>;

/** Eventos de la búsqueda progresiva (NDJSON, un objeto por línea). */
export type SearchStreamEvent =
  | { type: 'status'; stage: 'searching' | 'reviewing' | 'found'; message: string }
  | { type: 'product'; product: z.infer<typeof ProductResultSchema> }
  /** Páginas de tiendas que se revisarán en esta búsqueda. */
  | { type: 'planned'; pages: { url: string; merchantName: string }[] }
  /** Resultado de una página apenas termina (las demás pueden seguir en curso). */
  | { type: 'source'; source: SearchSource; productCount: number }
  | { type: 'done'; response: SearchResponse }
  | { type: 'error'; code: string; message: string; demoAvailable: boolean };

export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  firecrawlConfigured: z.boolean(),
  demoMode: z.boolean(),
  limits: z.object({
    searchLimit: z.number(),
    scrapeLimit: z.number(),
    scrapeConcurrency: z.number(),
    cacheTtlSeconds: z.number(),
    /** Fichas que se revisan automáticamente después de cada búsqueda real (0 = desactivado). */
    autoVerifyTop: z.number().default(0),
    /** Límite total de la búsqueda rápida y de la ampliada (ms). */
    quickDeadlineMs: z.number().optional(),
    extendedDeadlineMs: z.number().optional(),
  }),
  time: z.string(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    demoAvailable: z.boolean().optional(),
  }),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;
