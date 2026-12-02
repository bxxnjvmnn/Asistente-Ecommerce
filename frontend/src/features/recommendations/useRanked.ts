import { rankProducts, type RankedProduct } from '@pausa/shared';
import { useMemo } from 'react';
import { useSearch } from '../../store/search';

/**
 * Recomendaciones calculadas en el navegador sobre los resultados ya obtenidos:
 * cambiar el presupuesto o una preferencia no vuelve a consultar Firecrawl.
 */
export function useRanked(): RankedProduct[] {
  const products = useSearch((s) => s.products);
  const criteria = useSearch((s) => s.criteria);
  return useMemo(() => {
    if (!criteria) return [];
    return rankProducts(products, {
      query: criteria.productTerm,
      budgetMax: criteria.budgetMax,
      requiredFeatures: criteria.requiredFeatures,
      preferences: criteria.preferences,
    });
  }, [products, criteria]);
}
