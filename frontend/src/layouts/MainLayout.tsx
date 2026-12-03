import { BRAND } from '@pausa/shared';
import { Accessibility, LayoutGrid, Menu, MessagesSquare, Scale, ShieldCheck, TriangleAlert, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { Logo } from '../components/Logo';
import { GuideHost } from '../features/floating-guide/GuideHost';
import { BuyDialog } from '../features/floating-guide/BuyDialog';
import { useGuideSync } from '../features/floating-guide/useGuideSync';
import { useAutoVerify } from '../features/verification/autoVerify';
import { ProductDetailsDialog } from '../features/search/ProductDetailsDialog';
import { VoiceHelpButton } from '../features/voice/VoiceHelpButton';
import { useVoiceHelp } from '../features/voice/voiceHelp';
import { useApplyPreferences } from '../hooks/useApplyPreferences';
import { useShortcuts } from '../hooks/useShortcuts';
import { useAnnouncer } from '../store/announcer';
import { useCompare } from '../store/compare';
import { useHealth } from '../store/health';
import { usePreferences } from '../store/preferences';
import { useSearch } from '../store/search';

/** Dos modalidades de la misma plataforma. */
const MODES = [
  { to: '/', label: 'Modo asistido', hint: `${BRAND.name} te guía`, icon: MessagesSquare, end: true },
  { to: '/explorar', label: 'Modo exploración', hint: 'Catálogo y filtros', icon: LayoutGrid, end: false },
];

const NAV = [
  { to: '/comparar', label: 'Comparaciones', icon: Scale },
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
  useAutoVerify();
  useVoiceHelp();
  const { health, offline, load } = useHealth();
  const mode = useSearch((s) => s.mode);
  const compareCount = useCompare((s) => s.items.length);
  const polite = useAnnouncer((s) => s.polite);
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    void load();
  }, [load]);

  // Al cambiar de página (no en la carga inicial), el foco va al contenido principal.
  // Se compara con la ruta anterior para que StrictMode (efectos dobles) no robe el foco.
  const prevPath = useRef(location.pathname);
  useEffect(() => {
    if (prevPath.current === location.pathname) return;
    prevPath.current = location.pathname;
    setMenuOpen(false);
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
      <header className="z-40 border-b md:sticky md:top-0 border-slate-200 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
        <div className="border-b border-slate-100 bg-cloud/60">
          <div className="mx-auto flex max-w-7xl items-center justify-end gap-3 px-4 py-1.5">
            <p className="hidden font-semibold text-slate-700 sm:block">¿Te cuesta leer la pantalla?</p>
            <VoiceHelpButton />
          </div>
        </div>
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
          <NavLink to="/" className="mr-auto rounded-xl md:mr-0">
            <Logo taglineClass="hidden sm:block xl:hidden 2xl:block" />
            <span className="sr-only"> (ir al inicio)</span>
          </NavLink>
          <nav aria-label="Modalidad" className="order-last w-full md:order-none md:mx-auto md:w-auto">
            <ul className="grid grid-cols-2 gap-1 rounded-2xl bg-cloud p-1">
              {MODES.map(({ to, label, hint, icon: Icon, end }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={end}
                    className={({ isActive }) =>
                      `tap flex items-center justify-center gap-2 rounded-xl px-3 py-1.5 text-center font-semibold transition-colors ${isActive ? 'bg-white text-petrol shadow-sm ring-1 ring-petrol/10' : 'text-slate-700 hover:text-petrol'}`
                    }
                  >
                    <Icon aria-hidden className="h-5 w-5 shrink-0" />
                    <span className="leading-tight">{label}</span>
                    <span className="sr-only"> ({hint})</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <button
            type="button"
            className="btn-ghost !px-3 xl:hidden"
            aria-expanded={menuOpen}
            aria-controls="menu-secundario"
            onClick={() => setMenuOpen((v) => !v)}
          >
            {menuOpen ? <X aria-hidden className="h-5 w-5" /> : <Menu aria-hidden className="h-5 w-5" />}
            Menú
            {compareCount > 0 && !menuOpen && (
              <span className="rounded-full bg-teal-light px-2 text-sm font-bold text-ink">
                {compareCount}
                <span className="sr-only"> productos para comparar</span>
              </span>
            )}
          </button>
          <nav id="menu-secundario" aria-label="Principal" className={`${menuOpen ? 'block' : 'hidden'} w-full xl:block xl:w-auto`}>
            <ul className="flex flex-col gap-1 xl:flex-row">
              {NAV.map(({ to, label, icon: Icon }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    className={({ isActive }) => `tap inline-flex w-full items-center gap-2 rounded-xl px-3 py-2 font-semibold ${isActive ? 'bg-petrol text-white' : 'text-petrol hover:bg-petrol/5'}`}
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
          No pudimos conectar con el servidor de {BRAND.name}. Revisa que esté encendido (npm run dev).
        </p>
      )}
      <main id="contenido" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 outline-none sm:py-10">
        <Outlet />
      </main>
      <footer className="mt-8 border-t border-slate-200 bg-white">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 text-sm text-slate-700 md:grid-cols-3">
          <div className="space-y-2">
            <Logo />
            <p className="font-semibold text-petrol">{BRAND.motto}</p>
          </div>
          <div className="space-y-1">
            <p className="font-semibold text-petrol">Cómo funciona</p>
            <p>{BRAND.name} no vende productos: busca en tiendas, compara y te acompaña. La compra se hace en la tienda original. Los precios y el stock pueden cambiar: confírmalos siempre en la tienda.</p>
          </div>
          <div className="space-y-1">
            <p className="font-semibold text-petrol">Tus datos</p>
            <p>Sin cuentas. No pedimos contraseñas, claves ni datos de tarjetas. Las recomendaciones no son pagadas por ningún comercio.</p>
            <p>
              <NavLink to="/privacidad" className="font-semibold text-teal-dark underline">
                Privacidad y proveedores
              </NavLink>
            </p>
            <p className="text-slate-600">Prototipo para la Hackathon Tertulias 2026 (Chile).</p>
          </div>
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
