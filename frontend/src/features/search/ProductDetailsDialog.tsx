import { analyzeRisk, categoryLabel, CONFIRM_LABEL, formatCLP, formatDateTime, formatShipping, groupFor, UNKNOWN_LABEL } from '@pausa/shared';
import { ExternalLink, ShoppingCart } from 'lucide-react';
import { useMemo } from 'react';
import { Dialog } from '../../components/Dialog';
import { MerchantBadge } from '../../components/MerchantBadge';
import { PriceBlock } from '../../components/PriceBlock';
import { VerificationBadge } from '../verification/VerificationBadge';
import { ProductImage } from '../../components/ProductImage';
import { useSearch } from '../../store/search';
import { useUi } from '../../store/ui';
import { RiskResult } from '../fraud-protection/RiskResult';

function Row({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="grid grid-cols-1 gap-1 border-b border-slate-100 py-2 sm:grid-cols-3">
      <dt className="font-semibold text-petrol">{label}</dt>
      <dd className={`sm:col-span-2 ${value ? '' : 'text-warn-ink'}`}>{value ?? `${UNKNOWN_LABEL}. ${CONFIRM_LABEL}.`}</dd>
    </div>
  );
}

export function ProductDetailsDialog() {
  const { details: p, close, openBuy } = useUi();
  const products = useSearch((s) => s.products);

  const group = useMemo(() => (p ? groupFor(products, p.id) : null), [p, products]);
  const otherOffers = group ? group.offers.filter((o) => o.id !== p?.id) : [];
  // Revisión de señales de riesgo SEPARADA de la recomendación comercial.
  const risk = useMemo(() => (p?.productUrl && p.sourceType !== 'demo' ? analyzeRisk({ url: p.productUrl }) : null), [p]);

  if (!p) return <Dialog open={false} onClose={close} title="">{null}</Dialog>;
  const availability = p.availability === 'in_stock' ? 'Disponible según la tienda' : p.availability === 'out_of_stock' ? 'Sin stock según la tienda' : null;

  return (
    <Dialog open onClose={close} title={p.title} description={`${p.merchant.name}${p.sourceType === 'demo' ? ' · Producto ficticio de demostración' : ''}`} size="lg">
      <div className="grid gap-6 md:grid-cols-5">
        <div className="space-y-4 md:col-span-2">
          <ProductImage src={p.imageUrl} alt={p.title} category={p.category} className="h-56" />
          <PriceBlock product={p} large />
          <VerificationBadge product={p} showDetail />
          <MerchantBadge product={p} />
        </div>
        <div className="md:col-span-3">
          <dl>
            <Row label="Marca" value={p.brand} />
            <Row label="Modelo" value={p.model} />
            <Row label="Categoría" value={p.category ? categoryLabel(p.category) : null} />
            <Row label="Disponibilidad" value={availability} />
            <Row label="Despacho" value={p.shippingCost !== null || p.homeDelivery !== null ? formatShipping(p.shippingCost, p.homeDelivery) : null} />
            <Row label="Retiro en tienda" value={p.storePickup === true ? 'Disponible según la tienda' : p.storePickup === false ? 'No disponible' : null} />
            <Row label="Entrega estimada" value={p.deliveryEstimate} />
            <Row label="Consultado" value={formatDateTime(p.fetchedAt)} />
          </dl>
          {p.description && <p className="mt-4 text-slate-700">{p.description}</p>}
          <h3 className="mt-4 text-lg font-bold text-petrol">Características informadas por la tienda</h3>
          {p.features.length ? (
            <ul className="mt-1 list-inside list-disc space-y-1">
              {p.features.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          ) : (
            <p className="text-warn-ink">{UNKNOWN_LABEL}.</p>
          )}
          <h3 className="mt-4 text-lg font-bold text-petrol">Facilidad de uso (según el texto de la tienda)</h3>
          {p.accessibilityFeatures.length ? (
            <ul className="mt-1 list-inside list-disc">
              {p.accessibilityFeatures.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          ) : (
            <p className="text-slate-700">La ficha no menciona características de facilidad de uso. No significa que no las tenga: confírmalo en la tienda.</p>
          )}
        </div>
      </div>

      {otherOffers.length > 0 && (
        <section className="mt-6">
          <h3 className="text-lg font-bold text-petrol">El mismo producto en otras tiendas</h3>
          <p className="text-sm text-slate-600">
            Coinciden: {group?.basis.join(', ')}.
            {group?.unverified.length ? ` No todas las tiendas informan: ${group.unverified.join(', ')}. Confírmalo en la ficha.` : ''}
          </p>
          <ul className="mt-2 space-y-2">
            {otherOffers.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-cloud p-3">
                <span>
                  <strong>{o.merchant.name}</strong> · {o.price !== null ? formatCLP(o.price) : 'precio no informado'}
                  {o.price !== null && p.price !== null && o.price !== p.price && (
                    <span className="text-slate-700"> ({o.price < p.price ? `${formatCLP(p.price - o.price)} menos` : `${formatCLP(o.price - p.price)} más`} que en {p.merchant.name})</span>
                  )}
                </span>
                <button type="button" className="btn-secondary !min-h-11" onClick={() => openBuy(o)}>
                  Comprar aquí con ayuda
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {risk && (
        <section className="mt-6">
          <h3 className="mb-2 text-lg font-bold text-petrol">Revisión de seguridad del enlace</h3>
          <RiskResult analysis={risk} compact />
        </section>
      )}

      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <button type="button" className="btn-primary flex-1" onClick={() => openBuy(p)} disabled={!p.productUrl}>
          <ShoppingCart aria-hidden className="h-5 w-5" /> Comprar con ayuda de PAUSA
        </button>
        {p.productUrl && (
          <a className="btn-secondary flex-1" href={p.productUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLink aria-hidden className="h-5 w-5" /> Ver ficha original
            <span className="sr-only"> (se abre en una pestaña nueva)</span>
          </a>
        )}
      </div>
      {p.sourceUrl && p.sourceType === 'firecrawl' && <p className="mt-3 break-all text-sm text-slate-600">Fuente: {p.sourceUrl}</p>}
    </Dialog>
  );
}
