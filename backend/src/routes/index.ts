import { analyzeRisk, PriceCheckRequestSchema, ProtectRequestSchema, SearchRequestSchema, type PriceCheckRequest, type HealthResponse, type SearchRequest, type SearchStreamEvent } from '@pausa/shared';
import { Router, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { AppConfig } from '../config';
import type { GuideRegistry } from '../guides/registry';
import { validateBody } from '../middleware/errors';
import type { DemoProvider } from '../services/demo/demoProvider';
import { SearchError } from '../services/search/providers';
import type { SearchService } from '../services/search/searchService';
import type { PriceCheckService } from '../services/verify/priceCheckService';
import type { StoreStats } from '../services/search/storeStats';

export interface RouteDeps {
  config: AppConfig;
  search: SearchService;
  /** null en modo demostración o sin API Key: no hay fichas reales que confirmar. */
  priceCheck: PriceCheckService | null;
  guides: GuideRegistry;
  demo: DemoProvider;
  firecrawlConfigured: boolean;
  stats?: StoreStats;
}

/** Cancela el trabajo pendiente (y los créditos) si el navegador abandona la búsqueda. */
function abortOnClose(res: Response): AbortController {
  const ctrl = new AbortController();
  // `res` se cierra al terminar la respuesta o si el cliente se desconecta antes.
  res.on('close', () => {
    if (!res.writableFinished) ctrl.abort();
  });
  return ctrl;
}

export function createRouter(deps: RouteDeps): Router {
  const r = Router();

  // Protege los créditos de Firecrawl. Las búsquedas demo no consumen créditos
  // (siguen cubiertas por el límite general de /api).
  const searchLimiter = rateLimit({
    windowMs: 60_000,
    limit: deps.config.searchRateLimitPerMinute,
    skip: (req) => deps.search.modeFor({ query: '', ...(req.body ?? {}) }) === 'demo',
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: { code: 'rate_limited', message: 'Hiciste muchas búsquedas seguidas. Espera un minuto e intenta de nuevo.' } },
  });

  r.get('/health', (_req, res) => {
    const body: HealthResponse = {
      status: 'ok',
      firecrawlConfigured: deps.firecrawlConfigured,
      demoMode: deps.config.demoMode,
      limits: {
        searchLimit: deps.config.searchLimit,
        scrapeLimit: deps.config.scrapeLimit,
        scrapeConcurrency: deps.config.scrapeConcurrency,
        cacheTtlSeconds: deps.config.cacheTtlSeconds,
        autoVerifyTop: deps.priceCheck ? deps.config.autoVerifyTop : 0,
        quickDeadlineMs: deps.config.searchDeadlineMs,
        extendedDeadlineMs: deps.config.searchExtendedDeadlineMs,
      },
      time: new Date().toISOString(),
    };
    res.json(body);
  });

  /** Rendimiento observado de cada comercio (temporal, sin datos de personas): para diagnóstico. */
  r.get('/stores/performance', (_req, res) => {
    res.json({ stores: deps.stats?.snapshot() ?? [], note: 'Datos en memoria de la última hora; se borran al reiniciar el servidor.' });
  });

  r.post('/products/search', searchLimiter, validateBody(SearchRequestSchema), async (req, res, next) => {
    const ctrl = abortOnClose(res);
    try {
      res.json(await deps.search.search(res.locals.body as SearchRequest, { signal: ctrl.signal }));
    } catch (err) {
      next(err);
    }
  });

  /** Búsqueda progresiva: NDJSON (un evento JSON por línea). */
  r.post('/products/search/stream', searchLimiter, validateBody(SearchRequestSchema), async (req, res) => {
    const ctrl = abortOnClose(res);
    res.status(200);
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    const send = (e: SearchStreamEvent) => {
      if (!res.writableEnded && !ctrl.signal.aborted) res.write(`${JSON.stringify(e)}\n`);
    };
    try {
      const response = await deps.search.search(res.locals.body as SearchRequest, {
        signal: ctrl.signal,
        emit: {
          status: (stage, message) => send({ type: 'status', stage, message }),
          product: (product) => send({ type: 'product', product }),
          planned: (pages) => send({ type: 'planned', pages }),
          source: (source, productCount) => send({ type: 'source', source, productCount }),
        },
      });
      send({ type: 'done', response });
    } catch (err) {
      if (err instanceof SearchError) {
        if (err.detail) console.warn(`[pausa] búsqueda fallida (${err.code}): ${err.detail}`);
        send({ type: 'error', code: err.code, message: err.message, demoAvailable: err.demoAvailable });
      } else {
        console.error('[pausa] error en búsqueda:', err instanceof Error ? err.message : err);
        send({ type: 'error', code: 'internal_error', message: 'Ocurrió un error inesperado en la búsqueda.', demoAvailable: true });
      }
    } finally {
      res.end();
    }
  });

  // Cada confirmación nueva consume 1 crédito: límite propio por IP.
  const priceCheckLimiter = rateLimit({
    windowMs: 60_000,
    limit: deps.config.searchRateLimitPerMinute * 2,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: { code: 'rate_limited', message: 'Hiciste muchas confirmaciones seguidas. Espera un minuto e intenta de nuevo.' } },
  });

  /** Confirma el precio en la ficha individual (solo comercios conocidos, solo fichas de producto). */
  r.post('/products/verify-price', priceCheckLimiter, validateBody(PriceCheckRequestSchema), async (_req, res, next) => {
    if (!deps.priceCheck) {
      res.status(409).json({ error: { code: 'demo_mode', message: 'En el modo demostración los productos y precios son ficticios: no hay una ficha real que confirmar.' } });
      return;
    }
    const ctrl = abortOnClose(res);
    try {
      res.json(await deps.priceCheck.check(res.locals.body as PriceCheckRequest, ctrl.signal));
    } catch (err) {
      next(err);
    }
  });

  /** Ficha de un producto del catálogo demostrativo (para la tienda de práctica VITRINA+). */
  r.get('/demo/products/:id', (req, res) => {
    const p = deps.demo.getById(String(req.params.id).slice(0, 40));
    if (!p) {
      res.status(404).json({ error: { code: 'not_found', message: 'Producto de demostración no encontrado' } });
      return;
    }
    res.json(p);
  });

  r.get('/guides', (_req, res) => {
    res.json({ guides: deps.guides.list() });
  });

  r.get('/guides/:retailerId', (req, res) => {
    const id = String(req.params.retailerId).toLowerCase();
    if (!/^[a-z0-9-]{1,40}$/.test(id)) {
      res.status(400).json({ error: { code: 'invalid_request', message: 'Identificador de comercio inválido' } });
      return;
    }
    res.json(deps.guides.get(id));
  });

  /** Análisis por reglas. NO descarga la URL: solo examina el texto del enlace. */
  r.post('/protect/analyze', validateBody(ProtectRequestSchema), (_req, res) => {
    const body = res.locals.body as { text?: string; url?: string };
    // No se almacena el mensaje: se analiza en memoria y se descarta.
    res.json(analyzeRisk(body));
  });

  return r;
}
