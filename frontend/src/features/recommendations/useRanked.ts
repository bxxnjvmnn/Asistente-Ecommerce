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
