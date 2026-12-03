/**
 * Búsqueda directa en las grandes cadenas de retail de Chile: PAUSA abre la página de resultados
 * del buscador interno de cada tienda (la misma que ve una persona) y lee sus tarjetas.
 *
 * Solo se incluyen tiendas cuya URL se VERIFICÓ con Firecrawl real (fecha en `verified`).
 * - Una visita por tienda y por búsqueda (sin rastreo masivo); ninguna inicia sesión.
 * - Si una tienda bloquea, pide sesión o no responde, se informa y se sigue con las demás.
 * - abc.cl: lapolar.cl redirigía a abc.cl en la prueba del 2026-12-03, por eso no se repite.
 * No verificadas (no respondieron con una página de resultados legible el 2026-12-03): Jumbo,
 * Santa Isabel, Unimarc, Tottus y PC Factory. Para esas categorías se complementa con la búsqueda web.
 */
export interface RetailSearchSite {
  /** id del comercio en KNOWN_MERCHANTS */
  merchantId: string;
  name: string;
  /** URL del buscador de la tienda; `{q}` se reemplaza por el término codificado. */
  template: string;
  verified: string;
  /** Tiempo observado en la verificación (ms), para pedir primero las rápidas. */
  observedMs: number;
}

export const RETAIL_SEARCH_SITES: RetailSearchSite[] = [
  { merchantId: 'falabella', name: 'Falabella', template: 'https://www.falabella.com/falabella-cl/search?Ntt={q}', verified: '2026-12-03', observedMs: 8_800 },
  { merchantId: 'sodimac', name: 'Sodimac', template: 'https://www.sodimac.cl/sodimac-cl/search?Ntt={q}', verified: '2026-12-03', observedMs: 8_100 },
  { merchantId: 'abcdin', name: 'abc', template: 'https://www.abc.cl/Busqueda/?q={q}', verified: '2026-12-03', observedMs: 6_000 },
  { merchantId: 'paris', name: 'Paris', template: 'https://www.paris.cl/search/?q={q}', verified: '2026-12-03', observedMs: 18_600 },
  { merchantId: 'ripley', name: 'Ripley', template: 'https://simple.ripley.cl/search/{q}', verified: '2026-12-03', observedMs: 19_600 },
  { merchantId: 'easy', name: 'Easy', template: 'https://www.easy.cl/search/{q}', verified: '2026-12-03', observedMs: 21_200 },
  { merchantId: 'hites', name: 'Hites', template: 'https://www.hites.com/search?q={q}', verified: '2026-12-03', observedMs: 40_000 },
  { merchantId: 'lider', name: 'Lider', template: 'https://www.lider.cl/search?q={q}', verified: '2026-12-03', observedMs: 42_100 },
];

/** Qué cadenas venden cada categoría (según su propia navegación). null = categoría desconocida: todas. */
const BY_CATEGORY: Record<string, { sites: string[]; complementWeb: boolean }> = {
  tecnologia: { sites: ['falabella', 'paris', 'ripley', 'lider', 'hites', 'abcdin', 'sodimac'], complementWeb: false },
  electrodomesticos: { sites: ['falabella', 'paris', 'ripley', 'lider', 'hites', 'abcdin', 'sodimac', 'easy'], complementWeb: false },
  hogar: { sites: ['falabella', 'paris', 'ripley', 'lider', 'sodimac', 'easy', 'hites', 'abcdin'], complementWeb: false },
  ferreteria: { sites: ['sodimac', 'easy', 'lider', 'falabella'], complementWeb: false },
  vestuario: { sites: ['falabella', 'paris', 'ripley', 'hites'], complementWeb: false },
  calzado: { sites: ['falabella', 'paris', 'ripley', 'hites'], complementWeb: false },
  supermercado: { sites: ['lider'], complementWeb: true },
  'cuidado-personal': { sites: ['lider', 'falabella', 'paris'], complementWeb: true },
  mascotas: { sites: ['lider', 'sodimac', 'easy'], complementWeb: true },
  movilidad: { sites: ['falabella', 'paris', 'ripley'], complementWeb: true },
  'ayudas-tecnicas': { sites: ['falabella', 'paris', 'ripley'], complementWeb: true },
};

export function retailSitesFor(category: string | null): { sites: RetailSearchSite[]; complementWeb: boolean } {
  const plan = category ? BY_CATEGORY[category] : undefined;
  if (!plan) return { sites: RETAIL_SEARCH_SITES, complementWeb: false };
  return { sites: RETAIL_SEARCH_SITES.filter((s) => plan.sites.includes(s.merchantId)), complementWeb: plan.complementWeb };
}

export function retailSearchUrl(site: RetailSearchSite, term: string): string {
  return site.template.replace('{q}', encodeURIComponent(term.trim().slice(0, 80)).replace(/%20/g, '+'));
}
