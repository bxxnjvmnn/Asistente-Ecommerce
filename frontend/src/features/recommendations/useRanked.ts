import { rankProducts, type RankedProduct } from '@pausa/shared';
import { useMemo } from 'react';
import { useSearch } from '../../store/search';

type RankInput = Pick<ReturnType<typeof useSearch.getState>, 'products' | 'criteria' | 'verifications'>;

/** Mismo cálculo para la pantalla, la conversación y las herramientas del asistente. */
export function rankFrom({ products, criteria, verifications }: RankInput): RankedProduct[] {
  if (!criteria) return [];
  return rankProducts(products, {
    query: criteria.productTerm,
    budgetMax: criteria.budgetMax,
    requiredFeatures: criteria.requiredFeatures,
    preferences: criteria.preferences,
    verifications,
  });
}

/**
 * Recomendaciones calculadas en el navegador sobre los resultados ya obtenidos:
 * cambiar el presupuesto o una preferencia no vuelve a consultar Firecrawl.
 * Las fichas ya revisadas (verificación automática o manual) mandan sobre lo leído en la lista.
 */
export function useRanked(): RankedProduct[] {
  const products = useSearch((s) => s.products);
  const criteria = useSearch((s) => s.criteria);
  const verifications = useSearch((s) => s.verifications);
  return useMemo(() => rankFrom({ products, criteria, verifications }), [products, criteria, verifications]);
}

/**
 * Orden en pantalla: primero las recomendaciones ya presentadas (si siguen siendo recomendables),
 * después el resto según el ranking actual. Así, si llega una alternativa mejor desde una tienda lenta,
 * la lista que la persona está mirando no cambia sin aviso.
 */
export function displayOrder(ranked: RankedProduct[], pinnedIds: string[] | null): RankedProduct[] {
  if (!pinnedIds?.length) return ranked;
  const byId = new Map(ranked.map((r) => [r.product.id, r]));
  const first = pinnedIds.map((id) => byId.get(id)).filter((r): r is RankedProduct => Boolean(r && !r.excludedReason));
  const ids = new Set(first.map((r) => r.product.id));
  return [...first, ...ranked.filter((r) => !ids.has(r.product.id))];
}

/** Alternativas que hoy estarían entre las `k` primeras y no se muestran arriba (llegaron después). */
export function newerThanPinned(ranked: RankedProduct[], pinnedIds: string[] | null, k: number): RankedProduct[] {
  if (!pinnedIds?.length) return [];
  return ranked
    .filter((r) => !r.excludedReason)
    .slice(0, k)
    .filter((r) => !pinnedIds.includes(r.product.id));
}

export function useDisplayed(): RankedProduct[] {
  const ranked = useRanked();
  const pinned = useSearch((s) => s.pinnedIds);
  return useMemo(() => displayOrder(ranked, pinned), [ranked, pinned]);
}
