import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError, type ZodType } from 'zod';
import { SearchError } from '../services/search/providers';

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Valida req.body con Zod y deja el resultado en res.locals.body. */
export function validateBody(schema: ZodType): RequestHandler {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      res.status(400).json({ error: { code: 'invalid_request', message: first ? `${first.path.join('.') || 'solicitud'}: ${first.message}` : 'Solicitud inválida' } });
      return;
    }
    res.locals.body = parsed.data;
    next();
  };
}

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { code: 'not_found', message: 'Recurso no encontrado' } });
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (res.headersSent) return;
  if (err instanceof SearchError) {
    res.status(err.httpStatus).json({ error: { code: err.code, message: err.message, demoAvailable: err.demoAvailable } });
    return;
  }
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message } });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({ error: { code: 'invalid_request', message: 'Solicitud inválida' } });
    return;
  }
  if (err && typeof err === 'object' && 'type' in err && (err as { type: string }).type === 'entity.too.large') {
    res.status(413).json({ error: { code: 'payload_too_large', message: 'La solicitud es demasiado grande' } });
    return;
  }
  if (err && typeof err === 'object' && 'type' in err && (err as { type: string }).type === 'entity.parse.failed') {
    res.status(400).json({ error: { code: 'invalid_json', message: 'El cuerpo de la solicitud no es JSON válido' } });
    return;
  }
  // No se filtran detalles internos (ni claves) al cliente.
  console.error('[pausa] error no controlado:', err instanceof Error ? err.message : err);
  res.status(500).json({ error: { code: 'internal_error', message: 'Ocurrió un error inesperado' } });
};
