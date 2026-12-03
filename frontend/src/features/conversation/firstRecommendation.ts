import { topSettled } from '@pausa/shared';
import { useHealth } from '../../store/health';
import { useSearch } from '../../store/search';
import { rankFrom } from '../recommendations/useRanked';

/**
 * ¿Cuándo puede PAUSA dar la PRIMERA recomendación sin esperar a las tiendas lentas?
 *
 * - Apenas las mejores alternativas tienen su ficha revisada (o quedaron pendientes), aunque la búsqueda
 *   siga en curso: la recomendación se presenta como preliminar y se dice qué tiendas faltan.
 * - Si la búsqueda terminó, se espera la revisión de fichas como máximo `afterDoneMs`.
 * - Límite global (`capMs` desde que empezó): se recomienda con lo que haya, marcando lo no confirmado.
 */
export type FirstRecommendation = 'ready' | 'error' | 'superseded';

export interface FirstRecommendationOptions {
  capMs?: number;
  afterDoneMs?: number;
}

export function firstRecommendationCap(): number {
  const h = useHealth.getState().health?.limits;
  const scope = useSearch.getState().scope;
  const deadline = scope === 'extended' ? h?.extendedDeadlineMs : h?.quickDeadlineMs;
  return (deadline ?? 40_000) + 5_000;
}

export function waitFirstRecommendation(searchId: number, opts: FirstRecommendationOptions = {}): Promise<FirstRecommendation> {
  const capMs = opts.capMs ?? firstRecommendationCap();
  const afterDoneMs = opts.afterDoneMs ?? 20_000;
  const verifies = (useHealth.getState().health?.limits.autoVerifyTop ?? 0) > 0;
  const startedAt = Date.now();
  let doneAt: number | null = null;

  return new Promise((resolve) => {
    let settled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let unsub: () => void = () => {};
    const finish = (v: FirstRecommendation) => {
      if (settled) return;
      settled = true;
      unsub();
      timers.forEach(clearTimeout);
      resolve(v);
    };
    const check = () => {
      const s = useSearch.getState();
      if (s.searchId !== searchId) return finish('superseded');
      if (s.status === 'error') return finish('error');
      const done = s.status !== 'loading';
      if (done && doneAt === null) {
        doneAt = Date.now();
        timers.push(setTimeout(check, afterDoneMs + 5));
      }
      const ranked = rankFrom(s);
      const k = Math.min(s.visibleCount || 3, useHealth.getState().health?.limits.autoVerifyTop || 3);
      if (done && (!verifies || s.mode !== 'firecrawl' || ranked.length === 0)) return finish('ready');
      const real = ranked.some((r) => r.product.sourceType === 'firecrawl');
      if (verifies && real && topSettled(ranked, k, done)) return finish('ready');
      if (done && doneAt !== null && Date.now() - doneAt >= afterDoneMs) return finish('ready');
      // Límite global: con al menos una alternativa recomendable, se recomienda lo que haya.
      if (Date.now() - startedAt >= capMs && ranked.some((r) => !r.excludedReason)) return finish('ready');
    };
    unsub = useSearch.subscribe(check);
    timers.push(setTimeout(check, capMs + 5));
    check();
  });
}
