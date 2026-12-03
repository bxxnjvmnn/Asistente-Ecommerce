import { Volume2, VolumeX } from 'lucide-react';
import { useAnnouncer } from '../../store/announcer';
import { isSynthesisSupported } from './speech';
import { setVoiceHelp, useVoiceHelpEnabled } from './voiceHelp';

/** Botón visible en todas las páginas para activar o desactivar la ayuda por voz. */
export function VoiceHelpButton() {
  const on = useVoiceHelpEnabled();
  const raise = useAnnouncer((s) => s.raise);

  function toggle() {
    if (!on && !isSynthesisSupported()) {
      raise('Este navegador no puede leer en voz alta. Prueba con Google Chrome, Microsoft Edge o Safari actualizados.', 'warning');
      return;
    }
    setVoiceHelp(!on);
  }

  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={toggle}
      title={on ? 'Desactivar la lectura en voz alta' : 'Escuchar en voz alta lo que muestra la página (no usa el micrófono)'}
      className={`tap inline-flex items-center gap-2 rounded-xl px-3 py-2 font-semibold ring-2 transition-colors ${on ? 'bg-petrol text-white ring-petrol' : 'bg-white text-petrol ring-petrol/30 hover:bg-petrol/5'}`}
    >
      {on ? <Volume2 aria-hidden className="h-5 w-5" /> : <VolumeX aria-hidden className="h-5 w-5" />}
      <span>Ayuda por voz</span>
      <span aria-hidden className="text-sm font-bold">
        {on ? 'Sí' : 'No'}
      </span>
    </button>
  );
}
