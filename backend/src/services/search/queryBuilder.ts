import { normalizeText, parseQuery, type SearchRequest } from '@pausa/shared';

/**
 * Construye una consulta orientada a fichas de productos disponibles en Chile.
 * El presupuesto NO se agrega a la consulta: se aplica como filtro local sobre
 * los resultados, así cambiar el presupuesto no gasta créditos.
 */
export function buildSearchQuery(req: SearchRequest): { term: string; query: string } {
  const parsed = parseQuery(req.query);
  const term = (parsed.productTerm || req.query).trim().slice(0, 120);
  const features = (req.requiredFeatures ?? parsed.requiredFeatures)
    // características de accesibilidad se evalúan en la ficha; no restringen la búsqueda web
    .filter((f) => !['botones físicos', 'letras grandes'].includes(f))
    .slice(0, 3);
  const query = [term, ...features, 'precio', 'comprar', 'Chile'].join(' ').replace(/\s+/g, ' ').trim();
  return { term, query };
}

/** Clave de caché: depende solo de lo que cambia la consulta a Firecrawl. */
export function cacheKeyFor(req: SearchRequest, mode: 'firecrawl' | 'demo'): string {
  const { query } = buildSearchQuery(req);
  return `${mode}:${req.scope ?? 'quick'}:${normalizeText(query)}`;
}
