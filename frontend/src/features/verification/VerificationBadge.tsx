import { CHECK_LABELS, type CheckOutcome, type ProductResult, type ProductVerification } from '@pausa/shared';
import { BadgeCheck, CircleAlert, CircleDashed, CircleHelp, FlaskConical, Loader2, RefreshCw } from 'lucide-react';
import { useSearch } from '../../store/search';

type Tone = 'ok' | 'info' | 'warn' | 'muted';

const TONES: Record<Tone, string> = {
  ok: 'bg-ok/10 text-ok border-ok/25',
  info: 'bg-teal-light/20 text-petrol border-teal-dark/20',
  warn: 'bg-warn/15 text-warn-ink border-warn/40',
  muted: 'bg-slate-100 text-slate-700 border-slate-200',
};

function view(p: ProductResult, v: ProductVerification | undefined, busy: boolean): { tone: Tone; icon: typeof BadgeCheck; label: string; detail: string | null } {
  if (p.sourceType === 'demo') return { tone: 'warn', icon: FlaskConical, label: 'Producto ficticio de demostración', detail: null };
  if (busy) return { tone: 'info', icon: Loader2, label: 'Confirmando en la ficha de la tienda…', detail: null };
  if (!v) return { tone: 'muted', icon: CircleDashed, label: 'Precio leído de la lista de la tienda', detail: null };
  if (v.state === 'confirmed') return { tone: 'ok', icon: BadgeCheck, label: v.label, detail: v.detail };
  if (v.state === 'price_updated') return { tone: 'info', icon: RefreshCw, label: v.label, detail: v.detail };
  if (v.state === 'pending') return { tone: 'muted', icon: CircleHelp, label: v.label, detail: v.detail };
  return { tone: 'warn', icon: CircleAlert, label: v.label, detail: v.detail };
}

/** Estado de verificación de un producto, siempre con texto (no depende solo del color). */
export function VerificationBadge({ product, showDetail = false }: { product: ProductResult; showDetail?: boolean }) {
  const v = useSearch((s) => s.verifications[product.id]);
  const busy = useSearch((s) => Boolean(s.verifying[product.id]));
  const { tone, icon: Icon, label, detail } = view(product, v, busy);
  return (
    <div className={`rounded-2xl border px-3 py-2 text-sm ${TONES[tone]}`}>
      <p className="flex items-center gap-2 font-semibold">
        <Icon aria-hidden className={`h-4 w-4 shrink-0 ${busy ? 'animate-spin motion-reduce:animate-none' : ''}`} />
        {label}
      </p>
      {showDetail && detail && <p className="mt-1 font-normal text-ink">{detail}</p>}
    </div>
  );
}

const OUTCOME: Record<CheckOutcome, string> = { ok: 'Coincide', different: 'Distinto', unknown: 'Sin confirmar', not_applicable: 'No aplica' };

/** Detalle de lo revisado en la ficha (para la ficha del producto y "Comprar con ayuda"). */
export function VerificationChecks({ verification }: { verification: ProductVerification }) {
  return (
    <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
      {(Object.keys(CHECK_LABELS) as (keyof ProductVerification['checks'])[]).map((k) => (
        <div key={k} className="contents">
          <dt className="text-slate-700">{CHECK_LABELS[k]}</dt>
          <dd className={`font-semibold ${verification.checks[k] === 'different' ? 'text-warn-ink' : verification.checks[k] === 'ok' ? 'text-ok' : 'text-slate-700'}`}>{OUTCOME[verification.checks[k]]}</dd>
        </div>
      ))}
    </dl>
  );
}
