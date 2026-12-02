import { ChevronDown, ChevronUp, PictureInPicture2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router';
import { useGuide } from '../../store/guide';
import { usePreferences } from '../../store/preferences';
import { blockMicrophone } from '../voice/speech';
import { GuidePanel } from './GuidePanel';
import { isPipSupported, openPipWindow, syncHtmlAttributes, usePip } from './pip';
import { SITUATIONS } from './situations';

/**
 * Muestra la guía en la ventana flotante (Document PiP) si está abierta;
 * si no, como panel dentro de PAUSA. Mantiene el mismo estado en ambos casos.
 */
export function GuideHost() {
  const active = useGuide((s) => s.active);
  const step = useGuide((s) => (s.guide ? s.guide.steps[s.stepIndex] : null));
  const situationId = useGuide((s) => s.situationId);
  const { win, restored, error } = usePip();
  const prefs = usePreferences();
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();

  // Pasos sensibles (contraseñas, pagos): micrófono apagado.
  useEffect(() => {
    const sensitive = Boolean(active && (step?.sensitive || SITUATIONS.find((s) => s.id === situationId)?.sensitive));
    blockMicrophone(sensitive);
  }, [active, step, situationId]);

  // Las preferencias de accesibilidad también se aplican en la ventana flotante.
  useEffect(() => {
    if (win) syncHtmlAttributes(win);
  }, [win, prefs]);

  if (!active) return null;
  if (win) return createPortal(<GuidePanel inPip />, win.document.body);
  if (location.pathname.startsWith('/guia')) return null; // la página /guia ya muestra la guía

  return (
    <aside aria-label="Guía de compra" className="fixed inset-x-2 bottom-2 z-40 sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-[24rem]">
      <div className="card max-h-[80vh] overflow-y-auto border-2 border-teal-dark p-3 shadow-2xl">
        <div className="mb-2 flex items-center gap-2">
          <button type="button" className="btn-ghost flex-1 justify-start !px-2" aria-expanded={!collapsed} onClick={() => setCollapsed((c) => !c)}>
            {collapsed ? <ChevronUp aria-hidden className="h-5 w-5" /> : <ChevronDown aria-hidden className="h-5 w-5" />}
            {collapsed ? 'Mostrar guía' : 'Minimizar guía'}
          </button>
          {isPipSupported() && (
            <button type="button" className="btn-secondary !px-3" onClick={() => void openPipWindow()}>
              <PictureInPicture2 aria-hidden className="h-5 w-5" /> Ventana flotante
            </button>
          )}
        </div>
        {restored && !collapsed && <p className="mb-2 rounded-xl bg-teal-light/20 p-2 text-sm">Cerraste la ventana flotante. La guía sigue aquí, en el mismo paso.</p>}
        {error && !collapsed && <p role="alert" className="mb-2 rounded-xl bg-warn/10 p-2 text-sm text-warn-ink">{error}</p>}
        {!collapsed && <GuidePanel />}
      </div>
    </aside>
  );
}
