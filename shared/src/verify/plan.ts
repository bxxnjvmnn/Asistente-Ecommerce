import type { RankedProduct } from '../ranking/recommend';

/**
 * Verificación ANTICIPADA: qué fichas revisar y cuándo, mientras la búsqueda sigue en curso.
 * La usan la interfaz (features/verification/autoVerify.ts) y la medición real (backend/scripts/flow-firecrawl.ts),
 * para que lo medido sea lo mismo que vive la persona.
 *
 * - Empieza cuando hay alternativas suficientes: `top` recomendables y al menos `minStores` tiendas terminadas
 *   (o cuando la búsqueda terminó).
 * - Revisa las `top` mejores; si una sale agotada, inexistente u otro producto, entra la siguiente.
 * - Un precio anormalmente bajo dispara una revisión adicional (`outlierChecks`), en vez de excluirlo.
 * - Créditos acotados: nunca más de `maxChecks` fichas por búsqueda, y nunca la misma ficha dos veces.
 */
export interface VerifyPlanOptions {
  top: number;
  /** Fichas como máximo por búsqueda (sin contar las de precio anormalmente bajo). */
  maxChecks: number;
  /** Revisiones adicionales por precio anormalmente bajo. */
  outlierChecks: number;
  minStores: number;
}

export const DEFAULT_VERIFY_PLAN: VerifyPlanOptions = { top: 3, maxChecks: 5, outlierChecks: 1, minStores: 2 };

export interface VerifyPlanState {
  ranked: RankedProduct[];
  /** Ids ya intentados en esta búsqueda (terminados o en curso). */
  attempted: ReadonlySet<string>;
  /** Ids intentados por precio anormalmente bajo. */
  outliersAttempted: ReadonlySet<string>;
  searchDone: boolean;
  /** Tiendas que ya respondieron (con o sin productos). */
  finishedStores: number;
}

const verifiable = (r: RankedProduct) => r.product.sourceType === 'firecrawl' && !r.verification;

export function earlyVerificationReady(st: Pick<VerifyPlanState, 'ranked' | 'searchDone' | 'finishedStores'>, o: VerifyPlanOptions = DEFAULT_VERIFY_PLAN): boolean {
  if (st.searchDone) return true;
  const recommendable = st.ranked.filter((r) => !r.excludedReason).length;
  return recommendable >= o.top && st.finishedStores >= o.minStores;
}

/** Próximas fichas a revisar: primero las mejores alternativas, luego las de precio anormalmente bajo. */
export function nextToVerify(st: VerifyPlanState, o: VerifyPlanOptions = DEFAULT_VERIFY_PLAN): { ids: string[]; outliers: string[] } {
  if (!earlyVerificationReady(st, o)) return { ids: [], outliers: [] };
  const recommendable = st.ranked.filter((r) => !r.excludedReason);
  const regularBudget = o.maxChecks - [...st.attempted].filter((id) => !st.outliersAttempted.has(id)).length;
  const ids = recommendable
    .slice(0, o.top)
    .filter((r) => verifiable(r) && !st.attempted.has(r.product.id))
    .slice(0, Math.max(0, regularBudget))
    .map((r) => r.product.id);
  const outlierBudget = o.outlierChecks - st.outliersAttempted.size;
  const outliers = recommendable
    .slice(0, o.top * 3)
    .filter((r) => r.priceOutlier && verifiable(r) && !st.attempted.has(r.product.id) && !ids.includes(r.product.id))
    .slice(0, Math.max(0, outlierBudget))
    .map((r) => r.product.id);
  return { ids, outliers };
}

/** ¿Las mejores `top` alternativas ya tienen su ficha revisada (o quedaron pendientes)? */
export function topSettled(ranked: RankedProduct[], top: number, searchDone: boolean): boolean {
  const best = ranked.filter((r) => !r.excludedReason).slice(0, top);
  if (!best.length) return searchDone;
  if (!searchDone && best.length < top) return false;
  return best.every((r) => r.product.sourceType !== 'firecrawl' || r.verification !== null);
}
