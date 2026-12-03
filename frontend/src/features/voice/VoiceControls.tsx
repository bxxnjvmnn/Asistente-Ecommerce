import { BRAND } from '@pausa/shared';
import { Keyboard, Mic, MicOff, RotateCcw, Square, Volume2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Dialog } from '../../components/Dialog';
import { usePreferences } from '../../store/preferences';
import { recognitionSupport, repeatLast, retryListening, startListening, stopListening, stopSpeaking, useVoice } from './speech';

/**
 * Consentimiento informado antes del primer uso del micrófono: qué pasa con la voz,
 * quién la procesa y la alternativa escrita. Se puede retirar en Accesibilidad.
 */
export function VoiceConsentDialog({ open, onAccept, onClose }: { open: boolean; onAccept: () => void; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Antes de usar el micrófono">
      <div className="space-y-3">
        <ul className="list-disc space-y-1.5 pl-5 text-ink">
          <li>El micrófono se enciende solo cuando presionas el botón y se apaga al terminar tu frase.</li>
          <li>
            El reconocimiento de voz lo hace <strong>tu navegador</strong>. En Google Chrome, el audio se envía a los servicios de Google para convertirlo en texto.
          </li>
          <li>PAUSA recibe solo el texto. No guarda grabaciones ni la conversación: se borra al recargar la página.</li>
          <li>No digas contraseñas, claves, códigos SMS ni datos de tarjetas. PAUSA nunca los pide.</li>
          <li>Puedes escribir en vez de hablar: todo funciona igual.</li>
        </ul>
        <p className="text-sm text-slate-700">
          Puedes retirar este permiso en <Link to="/accesibilidad" className="font-semibold text-teal-dark underline" onClick={onClose}>Accesibilidad</Link>. Más información en{' '}
          <Link to="/privacidad" className="font-semibold text-teal-dark underline" onClick={onClose}>Privacidad</Link>.
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <button type="button" className="btn-primary" onClick={onAccept}>
            <Mic aria-hidden className="h-5 w-5" /> Entiendo, activar el micrófono
          </button>
          <button type="button" className="btn-secondary" onClick={onClose}>
            <Keyboard aria-hidden className="h-5 w-5" /> Prefiero escribir
          </button>
        </div>
      </div>
    </Dialog>
  );
}

interface MicButtonProps {
  onResult: (text: string) => void;
  size?: 'lg' | 'md';
  label?: string;
}

/** Botón de micrófono: activación voluntaria, indicador visible y alternativa escrita. */
export function MicButton({ onResult, size = 'lg', label = 'Hablar' }: MicButtonProps) {
  const { listening, micBlocked } = useVoice();
  const { supported, reason } = recognitionSupport();
  const consent = usePreferences((s) => s.voiceConsent);
  const [asking, setAsking] = useState(false);
  const dims = size === 'lg' ? 'h-16 w-16 sm:h-[4.5rem] sm:w-[4.5rem]' : 'h-14 w-14';

  if (!supported) {
    return (
      <button type="button" className={`btn-secondary ${dims} shrink-0 rounded-full !p-0`} disabled aria-label="Buscar hablando no está disponible en este navegador" title={reason ?? undefined}>
        <MicOff aria-hidden className="h-7 w-7" />
      </button>
    );
  }
  return (
    <>
    <VoiceConsentDialog
      open={asking}
      onClose={() => setAsking(false)}
      onAccept={() => {
        usePreferences.getState().set({ voiceConsent: true });
        setAsking(false);
        startListening(onResult);
      }}
    />
    <button
      type="button"
      onClick={() => (listening ? stopListening() : consent ? startListening(onResult) : setAsking(true))}
      disabled={micBlocked}
      aria-pressed={listening}
      aria-label={listening ? 'Dejar de escuchar' : micBlocked ? 'Micrófono apagado en este paso' : label}
      className={`tap ${dims} inline-flex shrink-0 items-center justify-center rounded-full text-white shadow-md transition-colors disabled:opacity-50 ${
        listening ? 'listening bg-danger' : 'bg-petrol hover:bg-teal-dark'
      }`}
    >
      {listening ? <Square aria-hidden className="h-7 w-7" fill="currentColor" /> : micBlocked ? <MicOff aria-hidden className="h-7 w-7" /> : <Mic aria-hidden className="h-8 w-8" />}
    </button>
    </>
  );
}

/** Estado de voz: escucha, transcripción, subtítulos y errores, siempre por escrito. */
export function VoiceStatus({ showTranscript = true }: { showTranscript?: boolean }) {
  const { listening, interim, error, canRetry, micBlocked, speaking, caption } = useVoice();
  const voiceOn = usePreferences((s) => s.voiceSearch);
  const { supported, reason } = recognitionSupport();
  return (
    <div className="space-y-2">
      {voiceOn && !supported && !error && <p className="text-center text-sm text-slate-700">{reason}</p>}
      <div role="status" aria-live="polite" className="min-h-0">
        {listening && (
          <p className="flex items-center gap-2 rounded-2xl bg-danger/10 px-4 py-2 font-semibold text-danger">
            <span className="inline-block h-3 w-3 rounded-full bg-danger" aria-hidden /> Micrófono activo: te estoy escuchando…
          </p>
        )}
        {showTranscript && interim && (
          <p className="rounded-2xl bg-white px-4 py-2 text-ink">
            <span className="font-semibold">Escuché: </span>“{interim}”
          </p>
        )}
      </div>
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-warn bg-warn/10 px-4 py-2 text-warn-ink">
          <p className="flex-1">{error}</p>
          {canRetry && !micBlocked && (
            <button type="button" className="btn-secondary !min-h-11" onClick={retryListening}>
              <RotateCcw aria-hidden className="h-5 w-5" /> Intentar de nuevo
            </button>
          )}
        </div>
      )}
      {speaking && showTranscript && caption && (
        <div className="flex items-start gap-3 rounded-2xl bg-petrol px-4 py-3 text-white">
          <Volume2 aria-hidden className="mt-1 h-5 w-5 shrink-0" />
          <p>
            <span className="sr-only">{BRAND.name} está diciendo: </span>
            {caption}
          </p>
          <button type="button" className="tap ml-auto rounded-xl bg-white/15 px-3 font-semibold hover:bg-white/25" onClick={stopSpeaking}>
            Detener voz
          </button>
        </div>
      )}
    </div>
  );
}

export function RepeatButton({ className = '' }: { className?: string }) {
  const { lastSpoken } = useVoice();
  return (
    <button type="button" className={`btn-ghost ${className}`} onClick={repeatLast} disabled={!lastSpoken}>
      <Volume2 aria-hidden className="h-5 w-5" /> Repetir respuesta
    </button>
  );
}
