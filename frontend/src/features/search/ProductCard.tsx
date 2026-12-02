import { formatDateTime, formatShipping, speakCLP, type RankedProduct } from '@pausa/shared';
import { CircleAlert, Eye, Scale, ShieldCheck, ShoppingCart, Truck, Volume2 } from 'lucide-react';
import { MerchantBadge } from '../../components/MerchantBadge';
import { PriceBlock } from '../../components/PriceBlock';
import { ProductImage } from '../../components/ProductImage';
import { useAnnouncer } from '../../store/announcer';
import { MAX_COMPARE, useCompare } from '../../store/compare';
import { usePreferences } from '../../store/preferences';
import { useSearch } from '../../store/search';
import { useUi } from '../../store/ui';
import { speak } from '../voice/speech';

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
    `En ${p.merchant.name}.`,
    p.seller.name ? `Vendido por ${p.seller.name}.` : '',
    p.features.slice(0, 2).join('. '),
    formatShipping(p.shippingCost, p.homeDelivery) + '.',
    r.explanation,
  ]
    .filter(Boolean)
    .join(' ');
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
    if (r.full) say(`Ya tienes ${MAX_COMPARE} productos para comparar. Quita uno para agregar otro.`);
    else say(r.added ? 'Agregado a la comparación' : 'Quitado de la comparación');
  }

  return (
    <article aria-labelledby={titleId} className={`card flex h-full flex-col gap-4 p-5 ${selected ? 'ring-4 ring-teal-dark' : ''}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-petrol px-3 py-1 text-sm font-bold text-white">Opción {position}</span>
        {selected && <span className="rounded-full bg-teal-light/40 px-3 py-1 text-sm font-bold text-petrol">Elegida</span>}
        {p.sponsored && <span className="rounded-full bg-slate-200 px-3 py-1 text-sm font-bold">Patrocinado</span>}
      </div>
      <ProductImage src={p.imageUrl} alt={p.title} category={p.category} />
      <h3 id={titleId} className="text-xl font-bold leading-snug text-ink">
        {p.title}
      </h3>
      <PriceBlock product={p} />
      <MerchantBadge product={p} />

      {p.features.length > 0 && (
        <ul className="list-inside list-disc space-y-0.5 text-slate-700" aria-label="Características principales">
          {p.features.slice(0, simple ? 2 : 3).map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      )}

      <p className="flex items-start gap-2 text-slate-700">
        <Truck aria-hidden className="mt-0.5 h-5 w-5 shrink-0" />
        <span>
          {formatShipping(p.shippingCost, p.homeDelivery)}
          {p.deliveryEstimate && <span className="block text-sm">{p.deliveryEstimate}</span>}
        </span>
      </p>

      {showReason && (
        <div className={`rounded-2xl p-3 ${ranked.excludedReason ? 'bg-warn/10 text-warn-ink' : 'bg-teal-light/15 text-petrol'}`}>
          <p className="flex items-start gap-2 font-medium">
            {ranked.excludedReason ? <CircleAlert aria-hidden className="mt-0.5 h-5 w-5 shrink-0" /> : <ShieldCheck aria-hidden className="mt-0.5 h-5 w-5 shrink-0" />}
            {ranked.explanation}
          </p>
          {ranked.notices.map((n) => (
            <p key={n} className="mt-1 font-semibold text-warn-ink">{n}</p>
          ))}
          {!simple && ranked.missingInfo.length > 0 && (
            <p className="mt-1 text-sm text-slate-700">Falta información: {ranked.missingInfo[0]}</p>
          )}
        </div>
      )}

      <p className="text-sm text-slate-600">
        Consultado: {formatDateTime(p.fetchedAt)} · {p.sourceType === 'demo' ? 'Dato de demostración (ficticio)' : 'Fuente: página pública de la tienda'}
      </p>

      <div className="mt-auto grid grid-cols-2 gap-2">
        <button type="button" className="btn-secondary" onClick={() => speak(productSummaryForSpeech(ranked, position))}>
          <Volume2 aria-hidden className="h-5 w-5" /> Escuchar
        </button>
        <button type="button" className="btn-secondary" aria-pressed={inCompare} onClick={onCompare}>
          <Scale aria-hidden className="h-5 w-5" /> {inCompare ? 'Comparando' : 'Comparar'}
        </button>
        <button type="button" className="btn-secondary col-span-2" onClick={() => { select(p.id); openDetails(p); }}>
          <Eye aria-hidden className="h-5 w-5" /> Ver detalles
        </button>
        <button type="button" className="btn-primary col-span-2" onClick={() => { select(p.id); openBuy(p); }} disabled={!p.productUrl}>
          <ShoppingCart aria-hidden className="h-5 w-5" /> Comprar con ayuda de PAUSA
        </button>
      </div>
    </article>
  );
}
