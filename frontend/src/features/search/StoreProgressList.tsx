import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { useSearch, type StoreProgress } from '../../store/search';

/** Estado real por tienda: cuántas se revisaron, cuáles fallaron. Sin porcentajes estimados. */
export function StoreProgressList({ compact = false }: { compact?: boolean }) {
  const progress = useSearch((s) => s.progress);
  if (!progress.length) return null;
  const label = (pg: StoreProgress) =>
    pg.state === 'pending'
      ? 'revisando…'
      : pg.state === 'ok'
        ? `${pg.productCount} ${pg.productCount === 1 ? 'producto' : 'productos'}`
        : pg.state === 'skipped'
          ? `omitida${pg.reason ? `: ${pg.reason}` : ''}`
          : `no se pudo revisar${pg.reason ? `: ${pg.reason}` : ''}`;
  return (
    <ul className={`${compact ? 'mt-2' : 'mt-3'} grid gap-1 sm:grid-cols-2`} aria-label="Tiendas en esta búsqueda">
      {progress.map((pg) => (
        <li key={pg.url} className="flex items-start gap-2">
          {pg.state === 'pending' ? (
            <Loader2 aria-hidden className="mt-1 h-4 w-4 shrink-0 animate-spin text-slate-500" />
          ) : pg.state === 'ok' ? (
            <CheckCircle2 aria-hidden className="mt-1 h-4 w-4 shrink-0 text-ok" />
          ) : (
            <AlertTriangle aria-hidden className="mt-1 h-4 w-4 shrink-0 text-warn-ink" />
          )}
          <span>
            <strong>{pg.merchantName}</strong>: {label(pg)}
            {pg.durationMs !== null && <span className="text-slate-600"> · {Math.max(1, Math.round(pg.durationMs / 1000))} s</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

