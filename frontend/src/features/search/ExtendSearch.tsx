import { Clock, Zap } from 'lucide-react';
import { useId } from 'react';
import { useAnnouncer } from '../../store/announcer';
import { useHealth } from '../../store/health';
import { useSearch } from '../../store/search';
import { newerThanPinned, rankFrom } from '../recommendations/useRanked';
import { announce } from '../voice/speech';

function joinEs(items: string[]): string {
  return items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}

/** Tiendas que la búsqueda rápida dejó para la ampliada (lentas, o que no respondieron a tiempo). */
export function useDeferredStores(): string[] {
  const sources = useSearch((s) => s.sources);
  return [...new Set(sources.filter((x) => x.deferred).map((x) => x.merchantName))];
}

/**
 * Después de una búsqueda rápida: consultar también las tiendas lentas. Las que ya respondieron
 * no se vuelven a pedir (sin créditos extra) y lo ya revisado se conserva.
 */
export function ExtendSearchButton() {
  const { status, mode, resultScope, criteria, run } = useSearch();
  const deferred = useDeferredStores();
  const extendedMs = useHealth((s) => s.health?.limits.extendedDeadlineMs ?? 80_000);
  if (status !== 'done' || mode !== 'firecrawl' || resultScope !== 'quick' || !criteria || !deferred.length) return null;

  async function extend() {
    await run({ query: criteria!.query, budgetMax: criteria!.budgetMax, preferences: criteria!.preferences, scope: 'extended', extend: true });
    const s = useSearch.getState();
    if (s.status !== 'done') return;
    const newer = newerThanPinned(rankFrom(s), s.pinnedIds, s.pinnedIds?.length ?? 0);
    const msg = newer.length
      ? `Terminé de consultar las demás tiendas. Hay ${newer.length === 1 ? 'una alternativa nueva que podría' : `${newer.length} alternativas nuevas que podrían`} convenirte más. Tu lista no cambió.`
      : `Terminé de consultar las demás tiendas. Tus recomendaciones se mantienen.`;
    useAnnouncer.getState().say(msg);
    announce(msg);
  }

  return (
    <div className="card flex flex-wrap items-center gap-3 p-4">
      <p className="flex-1">
        <span className="font-semibold text-petrol">Búsqueda rápida.</span> Faltan {joinEs(deferred)}, que suelen tardar más.
      </p>
      <button type="button" className="btn-secondary" onClick={() => void extend()}>
        <Clock aria-hidden className="h-5 w-5" /> Buscar también en {joinEs(deferred)}
      </button>
      <p className="w-full text-sm text-slate-600">Puede tardar hasta {Math.round(extendedMs / 1000)} s. Las tiendas que ya respondieron no se vuelven a consultar.</p>
    </div>
  );
}

/** Rápida (por defecto) o ampliada: solo con tiendas reales. */
export function ScopeSwitch({ className = '' }: { className?: string }) {
  const scope = useSearch((s) => s.scope);
  const setScope = useSearch((s) => s.setScope);
  const health = useHealth((s) => s.health);
  const preferDemo = useSearch((s) => s.preferDemo);
  const id = useId();
  if (!health || !health.firecrawlConfigured || health.demoMode || preferDemo) return null;
  const opts = [
    { v: 'quick' as const, label: 'Rápida', hint: `hasta ${Math.round((health.limits.quickDeadlineMs ?? 40_000) / 1000)} s, tiendas más ágiles`, icon: Zap },
    { v: 'extended' as const, label: 'Ampliada', hint: `hasta ${Math.round((health.limits.extendedDeadlineMs ?? 80_000) / 1000)} s, más tiendas`, icon: Clock },
  ];
  return (
    <fieldset className={`inline-flex flex-wrap items-center gap-2 ${className}`}>
      <legend id={id} className="sr-only">
        Tipo de búsqueda
      </legend>
      <span aria-hidden className="text-sm font-semibold text-slate-700">
        Búsqueda:
      </span>
      <div className="inline-flex rounded-full bg-cloud p-1">
        {opts.map(({ v, label, hint, icon: Icon }) => (
          <label key={v} title={hint} className={`tap inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-semibold ${scope === v ? 'bg-white text-petrol shadow-sm ring-1 ring-petrol/10' : 'text-slate-700'}`}>
            <input type="radio" name={`${id}-scope`} className="sr-only" checked={scope === v} onChange={() => setScope(v)} />
            <Icon aria-hidden className="h-4 w-4" /> {label}
            <span className="sr-only"> ({hint})</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
