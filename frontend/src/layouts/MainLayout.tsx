import { Accessibility, House, Scale, ShieldCheck, Telescope, TriangleAlert, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { Logo } from '../components/Logo';
import { GuideHost } from '../features/floating-guide/GuideHost';
import { BuyDialog } from '../features/floating-guide/BuyDialog';
import { useGuideSync } from '../features/floating-guide/useGuideSync';
import { ProductDetailsDialog } from '../features/search/ProductDetailsDialog';
import { useApplyPreferences } from '../hooks/useApplyPreferences';
import { useShortcuts } from '../hooks/useShortcuts';
import { useAnnouncer } from '../store/announcer';
import { useCompare } from '../store/compare';
import { useHealth } from '../store/health';
import { usePreferences } from '../store/preferences';
import { useSearch } from '../store/search';

const NAV = [
  { to: '/', label: 'Inicio', icon: House, end: true },
  { to: '/explorar', label: 'Explorar', icon: Telescope },
  { to: '/comparar', label: 'Mis comparaciones', icon: Scale },
  { to: '/comprar-seguro', label: 'Comprar seguro', icon: ShieldCheck },
  { to: '/accesibilidad', label: 'Accesibilidad', icon: Accessibility },
];

export function DemoBanner() {
  return (
    <div role="note" className="bg-warn px-4 py-2 text-center font-bold text-ink">
      <TriangleAlert aria-hidden className="mr-2 inline h-5 w-5 align-[-3px]" />
      Modo demostración: productos y precios ficticios
    </div>
  );
}

function AlertBanner() {
  const { alert, dismiss } = useAnnouncer();
  const visual = usePreferences((s) => s.visualAlerts);
  if (!alert) return null;
  const tone = { info: 'bg-petrol text-white', success: 'bg-ok text-white', warning: 'bg-warn text-ink', danger: 'bg-danger text-white' }[alert.tone];
  return (
    <div key={alert.id} role="alert" className={`${tone} ${visual ? 'visual-alert' : ''} sticky top-0 z-50 flex items-center gap-3 px-4 py-3 font-semibold`}>
      <TriangleAlert aria-hidden className="h-6 w-6 shrink-0" />
      <p className="flex-1">{alert.text}</p>
      <button type="button" onClick={dismiss} className="tap rounded-xl px-2 hover:bg-black/10" aria-label="Cerrar alerta">
        <X aria-hidden className="h-6 w-6" />
      </button>
    </div>
  );
}

export function MainLayout() {
  useApplyPreferences();
  useShortcuts();
  useGuideSync();
  const { health, offline, load } = useHealth();
  const mode = useSearch((s) => s.mode);
  const compareCount = useCompare((s) => s.items.length);
  const polite = useAnnouncer((s) => s.polite);
  const location = useLocation();

  useEffect(() => {
    void load();
  }, [load]);

  // Al cambiar de página (no en la carga inicial), el foco va al contenido principal.
  // Se compara con la ruta anterior para que StrictMode (efectos dobles) no robe el foco.
  const prevPath = useRef(location.pathname);
  useEffect(() => {
    if (prevPath.current === location.pathname) return;
    prevPath.current = location.pathname;
    document.getElementById('contenido')?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  const demo = mode === 'demo' || (mode === null && (health?.demoMode ?? false));

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#contenido" className="skip-link">
        Saltar al contenido
      </a>
      {demo && <DemoBanner />}
      <AlertBanner />
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <NavLink to="/" className="rounded-xl">
            <Logo />
            <span className="sr-only"> (ir al inicio)</span>
          </NavLink>
          <nav aria-label="Principal">
            <ul className="flex flex-wrap gap-1">
              {NAV.map(({ to, label, icon: Icon, end }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={end}
                    className={({ isActive }) => `tap inline-flex items-center gap-2 rounded-2xl px-3 py-2 font-semibold ${isActive ? 'bg-petrol text-white' : 'text-petrol hover:bg-petrol/5'}`}
                  >
                    <Icon aria-hidden className="h-5 w-5" />
                    <span>{label}</span>
                    {to === '/comparar' && compareCount > 0 && (
                      <span className="rounded-full bg-teal-light px-2 text-sm font-bold text-ink">
                        {compareCount}
                        <span className="sr-only"> productos</span>
                      </span>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      {offline && (
        <p role="alert" className="bg-danger px-4 py-2 text-center font-semibold text-white">
          No pudimos conectar con el servidor de PAUSA. Revisa que esté encendido (npm run dev).
        </p>
      )}
      <main id="contenido" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 outline-none sm:py-10">
        <Outlet />
      </main>
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl space-y-1 px-4 py-6 text-sm text-slate-600">
          <p className="font-semibold text-petrol">PAUSA AI — Compra sin miedo. Compra sin barreras.</p>
          <p>PAUSA no vende productos: busca, compara y te acompaña. Las compras se realizan en las tiendas originales. No garantizamos precios ni disponibilidad: confírmalos siempre en la tienda.</p>
          <p>Prototipo para la Hackathon Tertulias 2026 (Chile). Las recomendaciones no son pagadas por ningún comercio.</p>
        </div>
      </footer>
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {polite}
      </div>
      <GuideHost />
      <ProductDetailsDialog />
      <BuyDialog />
    </div>
  );
}
