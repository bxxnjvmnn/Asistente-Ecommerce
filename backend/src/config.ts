import 'dotenv/config';
import { z } from 'zod';

const bool = z
  .string()
  .optional()
  .transform((v) => (v === undefined ? undefined : ['1', 'true', 'yes', 'si'].includes(v.trim().toLowerCase())));

const int = (def: number, min: number, max: number) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v.trim() === '' ? def : Number(v)))
    .pipe(z.number().int().min(min).max(max));

const EnvSchema = z.object({
  FIRECRAWL_API_KEY: z.string().optional().transform((v) => (v && v.trim() ? v.trim() : null)),
  PORT: int(3001, 1, 65535),
  FRONTEND_URL: z.string().url().default('http://localhost:5173'),
  DEMO_MODE: bool,
  SEARCH_LIMIT: int(10, 1, 20),
  SCRAPE_LIMIT: int(5, 0, 10),
  SCRAPE_CONCURRENCY: int(2, 1, 5),
  CACHE_TTL_SECONDS: int(600, 0, 86_400),
  FIRECRAWL_TIMEOUT_MS: int(30_000, 1000, 120_000),
  FIRECRAWL_MAX_RETRIES: int(1, 0, 3),
  FIRECRAWL_PRODUCT_FORMAT: bool,
  SEARCH_RATE_LIMIT_PER_MINUTE: int(12, 1, 600),
  /** Proxies de confianza delante del servidor (0 en local; 1 detrás de Vercel). Define la IP de cada persona para los límites por minuto. */
  TRUST_PROXY: int(0, 0, 3),
  AUTO_VERIFY_TOP: int(3, 0, 5),
  FIRECRAWL_MAX_AGE_MS: int(600_000, 0, 172_800_000),
  FIRECRAWL_BASE_URL: z.string().url().default('https://api.firecrawl.dev'),
  RETAIL_SEARCH: bool,
  RETAIL_SEARCH_LIMIT: int(8, 1, 8),
  RETAIL_CONCURRENCY: int(4, 1, 8),
  RETAIL_TIMEOUT_MS: int(35_000, 5_000, 120_000),
  RETAIL_EXTENDED_TIMEOUT_MS: int(65_000, 5_000, 120_000),
  SEARCH_DEADLINE_MS: int(40_000, 5_000, 180_000),
  SEARCH_EXTENDED_DEADLINE_MS: int(80_000, 5_000, 180_000),
});

export interface AppConfig {
  firecrawlApiKey: string | null;
  port: number;
  frontendUrl: string;
  /** Catálogo demostrativo forzado por el equipo. */
  demoMode: boolean;
  searchLimit: number;
  scrapeLimit: number;
  scrapeConcurrency: number;
  cacheTtlSeconds: number;
  firecrawlTimeoutMs: number;
  firecrawlMaxRetries: number;
  useProductFormat: boolean;
  firecrawlBaseUrl: string;
  searchRateLimitPerMinute: number;
  /** Cuántas de las mejores alternativas se confirman automáticamente en su ficha (1 crédito c/u, con caché). */
  autoVerifyTop: number;
  /** Antigüedad máxima aceptada de la copia de Firecrawl para listas (ms). Las confirmaciones piden la página al día. */
  firecrawlMaxAgeMs: number;
  /** Buscar directamente en el buscador interno de las grandes cadenas (shared/src/retailSearch.ts). */
  retailSearch: boolean;
  retailSearchLimit: number;
  retailConcurrency: number;
  /** Tiempo por tienda en la búsqueda rápida (Lider y Hites suelen tardar más y quedan para la ampliada). */
  retailTimeoutMs: number;
  /** Tiempo por tienda en la búsqueda ampliada. */
  retailExtendedTimeoutMs: number;
  /** Límite total de una búsqueda (rápida / ampliada): lo que no termina a tiempo se informa como pendiente. */
  searchDeadlineMs: number;
  searchExtendedDeadlineMs: number;
  /** Proxies de confianza (`app.set('trust proxy', n)`). */
  trustProxy: number;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const e = EnvSchema.parse(env);
  return {
    firecrawlApiKey: e.FIRECRAWL_API_KEY,
    port: e.PORT,
    frontendUrl: e.FRONTEND_URL.replace(/\/$/, ''),
    // Sin API Key siempre se usa el modo demostrativo.
    demoMode: e.DEMO_MODE ?? !e.FIRECRAWL_API_KEY,
    searchLimit: e.SEARCH_LIMIT,
    scrapeLimit: e.SCRAPE_LIMIT,
    scrapeConcurrency: e.SCRAPE_CONCURRENCY,
    cacheTtlSeconds: e.CACHE_TTL_SECONDS,
    firecrawlTimeoutMs: e.FIRECRAWL_TIMEOUT_MS,
    firecrawlMaxRetries: e.FIRECRAWL_MAX_RETRIES,
    useProductFormat: e.FIRECRAWL_PRODUCT_FORMAT ?? true,
    firecrawlBaseUrl: e.FIRECRAWL_BASE_URL.replace(/\/$/, ''),
    searchRateLimitPerMinute: e.SEARCH_RATE_LIMIT_PER_MINUTE,
    autoVerifyTop: e.AUTO_VERIFY_TOP,
    firecrawlMaxAgeMs: e.FIRECRAWL_MAX_AGE_MS,
    retailSearch: e.RETAIL_SEARCH ?? true,
    retailSearchLimit: e.RETAIL_SEARCH_LIMIT,
    retailConcurrency: e.RETAIL_CONCURRENCY,
    retailTimeoutMs: e.RETAIL_TIMEOUT_MS,
    retailExtendedTimeoutMs: e.RETAIL_EXTENDED_TIMEOUT_MS,
    searchDeadlineMs: e.SEARCH_DEADLINE_MS,
    searchExtendedDeadlineMs: e.SEARCH_EXTENDED_DEADLINE_MS,
    trustProxy: e.TRUST_PROXY,
  };
}
