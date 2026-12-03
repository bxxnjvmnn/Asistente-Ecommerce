import { BadgeCheck, Loader2 } from 'lucide-react';
import { useSearch } from '../../store/search';

/** Estado real de la revisión automática de fichas (sin porcentajes estimados). */
export function AutoVerifyStatus() {
  const { status, checked, planned } = useSearch((s) => s.autoVerify);
  if (status === 'idle') return null;
  return (
    <p role="status" aria-live="polite" className={`flex items-center gap-2 rounded-2xl p-3 ${status === 'running' ? 'bg-teal-light/15 text-petrol' : 'bg-ok/10 text-ok'}`}>
      {status === 'running' ? <Loader2 aria-hidden className="h-5 w-5 animate-spin motion-reduce:animate-none" /> : <BadgeCheck aria-hidden className="h-5 w-5" />}
      <span className="font-semibold">
        {status === 'running'
          ? `Revisando la ficha de las mejores opciones en cada tienda (${checked} de ${planned} listas). Puedes ver los resultados mientras tanto.`
          : `Revisé ${checked} ${checked === 1 ? 'ficha' : 'fichas'} de tiendas. Cada tarjeta indica qué se confirmó y qué queda pendiente.`}
      </span>
    </p>
  );
}
