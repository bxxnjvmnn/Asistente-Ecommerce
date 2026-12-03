import { formatCLP, formatDateTime, formatShipping, speakCLP, type RankedProduct } from '@pausa/shared';
import { CircleAlert, Eye, Scale, ShieldCheck, ShoppingCart, Truck, Volume2 } from 'lucide-react';
import { MerchantBadge } from '../../components/MerchantBadge';
import { PriceBlock } from '../../components/PriceBlock';
import { ProductImage } from '../../components/ProductImage';
import { useAnnouncer } from '../../store/announcer';
import { MAX_COMPARE, useCompare } from '../../store/compare';
import { usePreferences } from '../../store/preferences';
import { useSearch } from '../../store/search';
import { useUi } from '../../store/ui';
import { VerificationBadge } from '../verification/VerificationBadge';
import { announce, speak } from '../voice/speech';

interface Props {
  ranked: RankedProduct;
  position: number;
  showReason?: boolean;
}

export function productSummaryForSpeech(r: RankedProduct, position?: number): string {
  const p = r.product;
  return [
    position !== undefined ? `Opción ${position}.` : '',
    `${p.title}.`,
    p.price !== null ? `Precio: ${speakCLP(p.price)}.` : 'La tienda no informa el precio.',
    r.totalCost !== null && p.shippingCost ? `Con despacho, el total es ${speakCLP(r.totalCost)}.` : '',
    `En ${p.merchant.name}.`,
    p.seller.name ? `Vendido por ${p.seller.name}.` : '',
    p.features.slice(0, 2).join('. '),
    formatShipping(p.shippingCost, p.homeDelivery) + '.',
    r.verification ? r.verification.detail : '',
    r.explanation,
  ]
    .filter(Boolean)
    .join(' ');
}

/** Total solo cuando la tienda informa precio y despacho; si no, se dice qué falta. */
export function TotalLine({ ranked }: { ranked: RankedProduct }) {
  const p = ranked.product;
  if (p.price === null) return null;
  if (ranked.totalCost !== null)
    return (
      <p className="text-sm text-slate-700">
        {p.shippingCost === 0 ? 'Total con despacho gratis: ' : 'Total con despacho: '}
        <strong className="text-ink">{formatCLP(ranked.totalCost)}</strong>
      </p>
    );
  return <p className="text-sm text-slate-700">Total: depende del despacho, que la tienda no informa.</p>;
}

export function ProductCard({ ranked, position, showReason = true }: Props) {
  const p = ranked.product;
  const { items, toggle } = useCompare();
  const inCompare = items.some((x) => x.id === p.id);
  const selected = useSearch((s) => s.selectedId === p.id);
  const select = useSearch((s) => s.select);
  const { openDetails, openBuy } = useUi();
  const say = useAnnouncer((s) => s.say);
  const simple = usePreferences((s) => s.simpleLanguage);
  const titleId = `prod-${p.id}`;

  function onCompare() {
    const r = toggle(p);
    const msg = r.full ? `Ya tienes ${MAX_COMPARE} productos para comparar. Quita uno para agregar otro.` : r.added ? 'Agregado a la comparación' : 'Quitado de la comparación';
    say(msg);
    announce(msg);
  }

  return (
    <article aria-labelledby={titleId} className={`card flex h-full flex-col overflow-hidden transition-shadow hover:shadow-md ${selected ? 'ring-4 ring-teal-dark' : ''}`}>
      <div className="relative border-b border-slate-100">
        <ProductImage src={p.imageUrl} alt={p.title} category={p.category} />
        <div className="absolute inset-x-3 top-3 flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-petrol px-3 py-1 text-sm font-bold text-white shadow-sm">Opción {position}</span>
          {selected && <span className="rounded-full bg-teal-light px-3 py-1 text-sm font-bold text-ink shadow-sm">Elegida</span>}
          {p.sponsored && <span className="rounded-full bg-slate-200 px-3 py-1 text-sm font-bold text-ink">Patrocinado</span>}
          <button type="button" className="tap ml-auto inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 text-sm font-semibold text-petrol shadow-sm ring-1 ring-petrol/15 hover:bg-white" onClick={() => speak(productSummaryForSpeech(ranked, position))}>
            <Volume2 aria-hidden className="h-4 w-4" /> Escuchar
          </button>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-5">
        <h3 id={titleId} className="text-lg font-bold leading-snug text-ink sm:text-xl">
          {p.title}
        </h3>
        <div className="space-y-1">
          <PriceBlock product={p} />
          <TotalLine ranked={ranked} />
        </div>
        <VerificationBadge product={p} />
        <MerchantBadge product={p} />

        {p.features.length > 0 && (
          <ul className="list-inside list-disc space-y-0.5 text-slate-700" aria-label="Características principales">
            {p.features.slice(0, simple ? 2 : 3).map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        )}

        <p className="flex items-start gap-2 text-slate-700">
          <Truck aria-hidden className="mt-1 h-5 w-5 shrink-0" />
          <span>
            {formatShipping(p.shippingCost, p.homeDelivery)}
            {p.deliveryEstimate && <span className="block text-sm">{p.deliveryEstimate}</span>}
          </span>
        </p>

        {showReason && (
          <div className={`rounded-2xl p-3 ${ranked.excludedReason ? 'bg-warn/10 text-warn-ink' : 'bg-teal-light/15 text-petrol'}`}>
            <p className="flex items-start gap-2 font-medium">
              {ranked.excludedReason ? <CircleAlert aria-hidden className="mt-1 h-5 w-5 shrink-0" /> : <ShieldCheck aria-hidden className="mt-1 h-5 w-5 shrink-0" />}
              <span>
                <span className="sr-only">Por qué la recomendamos: </span>
                {ranked.explanation}
              </span>
            </p>
            {ranked.notices.map((n) => (
              <p key={n} className="mt-1 font-semibold text-warn-ink">
                {n}
              </p>
            ))}
            {!simple && ranked.missingInfo.length > 0 && <p className="mt-1 text-sm text-slate-700">Falta información: {ranked.missingInfo[0]}</p>}
          </div>
        )}

        <p className="text-sm text-slate-600">
          Consultado: {formatDateTime(p.fetchedAt)} · {p.sourceType === 'demo' ? 'Dato de demostración (ficticio)' : 'Fuente: página pública de la tienda'}
        </p>

        <div className="mt-auto space-y-2 pt-1">
          <button type="button" className="btn-primary w-full" onClick={() => { select(p.id); openBuy(p); }} disabled={!p.productUrl}>
            <ShoppingCart aria-hidden className="h-5 w-5" /> Comprar con ayuda de PAUSA
          </button>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary min-w-[8rem] flex-1 !px-3" onClick={() => { select(p.id); openDetails(p); }}>
              <Eye aria-hidden className="h-5 w-5" /> Ver detalles
            </button>
            <button type="button" className="btn-secondary min-w-[8rem] flex-1 !px-3" aria-pressed={inCompare} onClick={onCompare}>
              <Scale aria-hidden className="h-5 w-5" /> {inCompare ? 'Comparando' : 'Comparar'}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
