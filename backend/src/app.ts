import cors from 'cors';
import express, { type Express } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { AppConfig } from './config';
import { GuideRegistry } from './guides/registry';
import { errorHandler, notFound } from './middleware/errors';
import { createRouter } from './routes';
import { DemoProvider } from './services/demo/demoProvider';
import { FirecrawlClient } from './services/firecrawl/client';
import { FirecrawlProvider } from './services/firecrawl/firecrawlProvider';
import { SearchService } from './services/search/searchService';
import { PriceCheckService } from './services/verify/priceCheckService';
import { StoreStats } from './services/search/storeStats';

export interface AppOverrides {
  fetchImpl?: typeof fetch;
}

export function createApp(config: AppConfig, overrides: AppOverrides = {}): Express {
  const client = new FirecrawlClient({
    apiKey: config.firecrawlApiKey,
    baseUrl: config.firecrawlBaseUrl,
    timeoutMs: config.firecrawlTimeoutMs,
    maxRetries: config.firecrawlMaxRetries,
    fetchImpl: overrides.fetchImpl,
  });
  const demo = new DemoProvider(config.frontendUrl);
  // Con DEMO_MODE=true no se consume Firecrawl: tampoco hay confirmación de precios.
  // Rendimiento de cada comercio (búsquedas y fichas), en memoria y temporal.
  const stats = new StoreStats();
  const priceCheck = client.configured && !config.demoMode ? new PriceCheckService(client, config.cacheTtlSeconds, stats) : null;
  const firecrawl = client.configured
    ? new FirecrawlProvider(client, {
        searchLimit: config.searchLimit,
        scrapeLimit: config.scrapeLimit,
        scrapeConcurrency: config.scrapeConcurrency,
        useProductFormat: config.useProductFormat,
        maxAgeMs: config.firecrawlMaxAgeMs,
        retail: config.retailSearch
          ? { limit: config.retailSearchLimit, concurrency: config.retailConcurrency, timeoutMs: config.retailTimeoutMs, extendedTimeoutMs: config.retailExtendedTimeoutMs }
          : undefined,
        deadlines: { quick: config.searchDeadlineMs, extended: config.searchExtendedDeadlineMs },
        stats,
        onStructured: (url, data) => priceCheck?.remember(url, data),
      })
    : null;
  const search = new SearchService({ firecrawl, demo, demoMode: config.demoMode, cacheTtlSeconds: config.cacheTtlSeconds });

  const app = express();
  app.disable('x-powered-by');
  // Solo se confía en X-Forwarded-For si hay un proxy conocido delante (Vercel: TRUST_PROXY=1).
  app.set('trust proxy', config.trustProxy > 0 ? config.trustProxy : false);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    next();
  });
  // CORS restringido al frontend configurado.
  app.use(cors({ origin: [config.frontendUrl], methods: ['GET', 'POST'], maxAge: 600 }));
  app.use(express.json({ limit: '16kb' }));
  app.use(
    '/api',
    rateLimit({
      windowMs: 60_000,
      limit: 120,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      // Mensaje comprensible (antes la interfaz mostraba "No pudimos conectar").
      message: { error: { code: 'rate_limited', message: 'Hay demasiadas solicitudes seguidas. Espera un minuto e intenta de nuevo.' } },
    }),
  );
  app.use('/api', createRouter({ config, search, priceCheck, guides: new GuideRegistry(), demo, firecrawlConfigured: client.configured, stats }));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
