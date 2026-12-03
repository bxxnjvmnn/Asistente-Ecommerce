import request from 'supertest';
import { describe, expect, it } from 'vitest';
import handler, { restoreUrl } from '../src/vercel';

/** Punto de entrada de Vercel: la regla `/api/?(.*)` → `/api?__path=$1` (scripts/build-vercel.mjs). */
describe('API en Vercel', () => {
  it('reconstruye la ruta original y conserva la consulta', () => {
    expect(restoreUrl('/api?__path=health')).toBe('/api/health');
    expect(restoreUrl('/api?__path=guides/falabella')).toBe('/api/guides/falabella');
    expect(restoreUrl('/api?q=1&__path=demo/products/demo-001')).toBe('/api/demo/products/demo-001?q=1');
    // Si Vercel ya entrega la ruta original, no se toca.
    expect(restoreUrl('/api/health')).toBe('/api/health');
  });

  it('responde como la API local (modo demostración)', async () => {
    const res = await request(handler).get('/api?__path=health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body).not.toHaveProperty('firecrawlApiKey');
  });
});
