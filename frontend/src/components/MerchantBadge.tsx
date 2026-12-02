import type { ProductResult } from '@pausa/shared';
import { Building2, Store, Users } from 'lucide-react';
import { MicroLesson } from '../features/education/MicroLesson';

/** Distingue comercio, marketplace y vendedor externo sin asumir quién vende. */
export function MerchantBadge({ product, showLesson = true }: { product: ProductResult; showLesson?: boolean }) {
  const { merchant, seller } = product;
  const isExternal = seller.type === 'marketplace_seller';
  return (
    <div className="space-y-1 text-base">
      <p className="flex flex-wrap items-center gap-2">
        <Store aria-hidden className="h-5 w-5 text-petrol" />
        <span className="font-semibold text-petrol">{merchant.name}</span>
        {merchant.isMarketplace && <span className="rounded-full bg-petrol/10 px-2 py-0.5 text-xs font-semibold text-petrol">Marketplace</span>}
        {product.sourceType === 'demo' && <span className="rounded-full bg-warn/20 px-2 py-0.5 text-xs font-bold text-warn-ink">Tienda ficticia</span>}
      </p>
      <div className="flex items-start gap-2 text-slate-700">
        {isExternal ? <Users aria-hidden className="mt-1 h-5 w-5 shrink-0" /> : <Building2 aria-hidden className="mt-1 h-5 w-5 shrink-0" />}
        <div className="min-w-0">
          {seller.name ? (
            <p>
              Vendido por <strong>{seller.name}</strong>
              {isExternal && ' (vendedor externo)'}
            </p>
          ) : (
            <p>Vendedor: no informado por la tienda</p>
          )}
          {showLesson && (isExternal || merchant.isMarketplace) && <MicroLesson id="externalSeller" label="¿Qué es un vendedor externo?" />}
        </div>
      </div>
    </div>
  );
}
