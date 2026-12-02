import { Mic, MicOff, Square, Volume2 } from 'lucide-react';
import { getRecognitionCtor, repeatLast, startListening, stopListening, stopSpeaking, useVoice } from './speech';

interface MicButtonProps {
  onResult: (text: string) => void;
  size?: 'lg' | 'md';
  label?: string;
}

/** Botón de micrófono: activación voluntaria, indicador visible y alternativa escrita. */
export function MicButton({ onResult, size = 'lg', label = 'Hablar' }: MicButtonProps) {
  const { listening, micBlocked } = useVoice();
  const supported = Boolean(getRecognitionCtor());
  const dims = size === 'lg' ? 'h-16 w-16 sm:h-[4.5rem] sm:w-[4.5rem]' : 'h-14 w-14';

  if (!supported) {
    return (
      <button type="button" className={`btn-secondary ${dims} shrink-0 rounded-full !p-0`} disabled aria-label="Búsqueda por voz no disponible en este navegador" title="Tu navegador no permite búsqueda por voz. Puedes escribir.">
        <MicOff aria-hidden className="h-7 w-7" />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => (listening ? stopListening() : startListening(onResult))}
      disabled={micBlocked}
      aria-pressed={listening}
      aria-label={listening ? 'Dejar de escuchar' : micBlocked ? 'Micrófono apagado en este paso' : label}
      className={`tap ${dims} inline-flex shrink-0 items-center justify-center rounded-full text-white shadow-md transition-colors disabled:opacity-50 ${
        listening ? 'listening bg-danger' : 'bg-petrol hover:bg-teal-dark'
      }`}
    >
      {listening ? <Square aria-hidden className="h-7 w-7" fill="currentColor" /> : micBlocked ? <MicOff aria-hidden className="h-7 w-7" /> : <Mic aria-hidden className="h-8 w-8" />}
    </button>
  );
}

/** Estado de voz: escucha, transcripción, subtítulos y errores, siempre por escrito. */
export function VoiceStatus({ showTranscript = true }: { showTranscript?: boolean }) {
  const { listening, interim, error, speaking, caption } = useVoice();
  return (
    <div className="space-y-2">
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
        <p role="alert" className="rounded-2xl border-2 border-warn bg-warn/10 px-4 py-2 text-warn-ink">
          {error}
        </p>
      )}
      {speaking && showTranscript && caption && (
        <div className="flex items-start gap-3 rounded-2xl bg-petrol px-4 py-3 text-white">
          <Volume2 aria-hidden className="mt-1 h-5 w-5 shrink-0" />
          <p>
            <span className="sr-only">PAUSA está diciendo: </span>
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
