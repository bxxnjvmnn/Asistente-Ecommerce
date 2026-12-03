import { FlaskConical, Globe } from 'lucide-react';
import { useId } from 'react';
import { useHealth } from '../../store/health';
import { useSearch } from '../../store/search';

/**
 * Dos modos independientes: tiendas reales (Firecrawl) o catálogo ficticio (sin consumo).
 * Si el servidor fuerza la demostración (DEMO_MODE=true) o no hay API Key, solo se informa.
 */
export function SourceSwitch({ className = '' }: { className?: string }) {
  const health = useHealth((s) => s.health);
  const preferDemo = useSearch((s) => s.preferDemo);
  const setPreferDemo = useSearch((s) => s.setPreferDemo);
  const id = useId();
  if (!health) return null;
  const realAvailable = health.firecrawlConfigured && !health.demoMode;
  if (!realAvailable) {
    return (
      <p className={`inline-flex items-center gap-2 rounded-full bg-warn/15 px-3 py-1 text-sm font-semibold text-warn-ink ${className}`}>
        <FlaskConical aria-hidden className="h-4 w-4" /> Modo demostración: productos ficticios, sin búsqueda en tiendas reales
      </p>
    );
  }
  const opts = [
    { demo: false, label: 'Tiendas reales', icon: Globe },
    { demo: true, label: 'Demostración', icon: FlaskConical },
  ];
  return (
    <fieldset className={`inline-flex flex-wrap items-center gap-2 ${className}`}>
      <legend id={id} className="sr-only">
        Dónde buscar
      </legend>
      <span aria-hidden className="text-sm font-semibold text-slate-700">
        Buscar en:
      </span>
      <div className="inline-flex rounded-full bg-cloud p-1">
        {opts.map(({ demo, label, icon: Icon }) => (
          <label key={label} className={`tap inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-semibold ${preferDemo === demo ? 'bg-white text-petrol shadow-sm ring-1 ring-petrol/10' : 'text-slate-700'}`}>
            <input type="radio" name={`${id}-src`} className="sr-only" checked={preferDemo === demo} onChange={() => setPreferDemo(demo)} />
            <Icon aria-hidden className="h-4 w-4" /> {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
