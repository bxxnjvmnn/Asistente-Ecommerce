import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from './app';
import { loadConfig } from './config';

/**
 * Punto de entrada de la API en Vercel (`npm run build:vercel` lo empaqueta en un solo archivo).
 *
 * Vercel envía todo `/api/...` a esta función mediante una regla que agrega la ruta original
 * como `__path` (ver scripts/build-vercel.mjs). Aquí se reconstruye `/api/<ruta>?<consulta>`
 * para que Express la reciba igual que en local, la entregue Vercel con o sin la ruta original.
 */
const app = createApp(loadConfig());

export const PATH_PARAM = '__path';

export function restoreUrl(url: string): string {
  const u = new URL(url, 'http://localhost');
  const path = u.searchParams.get(PATH_PARAM);
  if (path === null) return url;
  u.searchParams.delete(PATH_PARAM);
  const query = u.searchParams.toString();
  return `/api/${path.replace(/^\/+/, '')}${query ? `?${query}` : ''}`;
}

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  req.url = restoreUrl(req.url ?? '/');
  app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
