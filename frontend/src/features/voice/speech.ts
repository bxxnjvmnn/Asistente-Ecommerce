import { create } from 'zustand';
import { usePreferences } from '../../store/preferences';

/**
 * PAUSA Voice — Web Speech API del navegador (sin ElevenLabs en esta versión).
 * - SpeechRecognition / webkitSpeechRecognition para escuchar (es-CL).
 * - speechSynthesis para hablar.
 * El reconocimiento puede usar servicios del navegador y requerir internet: no es local ni offline.
 *
 * Diagnóstico real (2026-12-03, ver docs/ACCESSIBILITY.md §4.1): Brave expone `webkitSpeechRecognition` pero
 * no incluye el servicio de reconocimiento; siempre responde `network` sin enviar audio. Chrome sí se conecta.
 */

interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}
type RecognitionCtor = new () => SpeechRecognitionLike;

export function getRecognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * ¿Se puede usar el reconocimiento aquí? Brave declara la API pero no la hace funcionar
 * (`navigator.brave` es su forma pública de identificarse), así que se trata como no disponible.
 */
export function recognitionSupport(): { supported: boolean; reason: string | null } {
  if (!getRecognitionCtor()) return { supported: false, reason: 'Tu navegador no permite búsqueda por voz. Recomendamos Google Chrome de escritorio. Puedes escribir tu solicitud.' };
  if (typeof navigator !== 'undefined' && 'brave' in navigator) {
    return { supported: false, reason: 'Brave no ofrece el servicio de reconocimiento de voz. Puedes escribir tu solicitud, o usar Google Chrome o Microsoft Edge para hablar.' };
  }
  return { supported: true, reason: null };
}

export function isSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

const ERROR_MESSAGES: Record<string, string> = {
  'not-allowed': 'No tengo permiso para usar el micrófono. Puedes permitirlo en el candado junto a la dirección del navegador, o escribir tu solicitud.',
  'service-not-allowed': 'El navegador no permite el reconocimiento de voz aquí. Puedes escribir tu solicitud.',
  'no-speech': 'No escuché nada. Presiona el micrófono e intenta de nuevo, o escribe tu solicitud.',
  'audio-capture': 'No encontré un micrófono conectado. Puedes escribir tu solicitud.',
  // No afirmar que la persona no tiene internet: el fallo puede ser del servicio de reconocimiento del navegador.
  network: 'No pude conectar con el servicio de reconocimiento de voz del navegador. Puede ser un problema momentáneo del servicio. Intenta de nuevo o escribe tu solicitud.',
  aborted: '',
  'language-not-supported': 'Tu navegador no reconoce voz en español de Chile. Puedes escribir tu solicitud.',
  'bad-grammar': 'No pude escucharte bien. Intenta de nuevo o escribe tu solicitud.',
};

/** Errores en los que tiene sentido ofrecer "Intentar de nuevo". */
const RETRYABLE = new Set(['network', 'no-speech', 'audio-capture', 'start-failed', 'unknown']);

interface VoiceState {
  listening: boolean;
  speaking: boolean;
  interim: string;
  error: string | null;
  /** Código del navegador (`network`, `not-allowed`…), para diagnóstico y para ofrecer reintento. */
  errorCode: string | null;
  /** Se puede ofrecer "Intentar de nuevo". */
  canRetry: boolean;
  /** Texto que PAUSA está diciendo (subtítulo para quien no escucha). */
  caption: string;
  lastSpoken: string;
  /** Pasos sensibles (contraseñas, pagos): micrófono bloqueado. */
  micBlocked: boolean;
  set: (p: Partial<VoiceState>) => void;
}

export const useVoice = create<VoiceState>()((set) => ({
  listening: false,
  speaking: false,
  interim: '',
  error: null,
  errorCode: null,
  canRetry: false,
  caption: '',
  lastSpoken: '',
  micBlocked: false,
  set: (p) => set(p),
}));

let recognition: SpeechRecognitionLike | null = null;
/** Último destino del texto reconocido, para "Intentar de nuevo". */
let lastOnFinal: ((text: string) => void) | null = null;

function fail(code: string, message: string): void {
  useVoice.getState().set({ error: message || null, errorCode: code, canRetry: Boolean(message) && RETRYABLE.has(code) && lastOnFinal !== null, listening: false, interim: '' });
}

export function stopListening(): void {
  recognition?.abort();
  recognition = null;
  useVoice.getState().set({ listening: false, interim: '' });
}

/** Inicia la escucha por acción explícita del usuario. Nunca se activa sola. */
export function startListening(onFinal: (text: string) => void): void {
  const Ctor = getRecognitionCtor();
  const voice = useVoice.getState();
  const support = recognitionSupport();
  if (!Ctor || !support.supported) {
    voice.set({ error: support.reason, errorCode: 'unsupported', canRetry: false });
    return;
  }
  if (voice.micBlocked) {
    voice.set({ error: 'El micrófono está apagado en este paso para proteger tus datos.', errorCode: 'blocked', canRetry: false });
    return;
  }
  lastOnFinal = onFinal;
  // No escuchar mientras PAUSA habla.
  stopSpeaking();
  stopListening();
  const rec = new Ctor();
  rec.lang = 'es-CL';
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;
  // Cada manejador ignora eventos de una instancia anterior (por ejemplo, el `end` tardío de una
  // escucha abortada), para que no apague el indicador ni pierda la referencia de la escucha actual.
  const current = () => recognition === rec;
  rec.onstart = () => current() && useVoice.getState().set({ listening: true, error: null, errorCode: null, canRetry: false, interim: '' });
  rec.onresult = (e) => {
    if (!current()) return;
    let interim = '';
    let final = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) final += r[0].transcript;
      else interim += r[0].transcript;
    }
    useVoice.getState().set({ interim: final || interim });
    if (final.trim()) onFinal(final.trim());
  };
  rec.onerror = (e) => {
    if (!current()) return;
    const known = e.error in ERROR_MESSAGES;
    fail(known ? e.error : 'unknown', known ? ERROR_MESSAGES[e.error] : 'No pude escucharte bien. Intenta de nuevo o escribe tu solicitud.');
    if (typeof console !== 'undefined') console.info('[voz] error del reconocimiento:', e.error);
  };
  rec.onend = () => {
    if (!current()) return;
    useVoice.getState().set({ listening: false });
    recognition = null;
  };
  recognition = rec;
  try {
    rec.start();
  } catch {
    recognition = null;
    fail('start-failed', 'No pude iniciar el micrófono. Intenta de nuevo o escribe tu solicitud.');
  }
}

/** "Intentar de nuevo": vuelve a escuchar con el mismo destino. Requiere el clic de la persona. */
export function retryListening(): void {
  if (lastOnFinal) startListening(lastOnFinal);
}

export function blockMicrophone(blocked: boolean): void {
  if (blocked) stopListening();
  useVoice.getState().set({ micBlocked: blocked });
}

export function pickSpanishVoice(voices: SpeechSynthesisVoice[], preferredURI: string | null): SpeechSynthesisVoice | null {
  if (preferredURI) {
    const v = voices.find((x) => x.voiceURI === preferredURI);
    if (v) return v;
  }
  return (
    voices.find((v) => v.lang.toLowerCase() === 'es-cl') ??
    voices.find((v) => /^es-(419|us|mx|ar|co|pe)$/i.test(v.lang)) ??
    voices.find((v) => v.lang.toLowerCase().startsWith('es')) ??
    null
  );
}

/**
 * Prioridad de lectura:
 * - `interrupt` (por defecto): algo que la persona pidió (Tab, "Escuchar", cambiar de página). Se lee ya.
 * - `queue`: avisos automáticos (respuestas del asistente, progreso, alertas). Esperan a que termine
 *   la lectura actual, no se repiten si el mismo texto se acaba de leer, y no interrumpen un dictado.
 * `remember: false` = no reemplaza lo que repite "Repetir" (p. ej., el nombre de un botón leído al llegar con Tab).
 */
export interface SpeakOptions {
  remember?: boolean;
  priority?: 'interrupt' | 'queue';
}

const DEDUPE_MS = 4_000;
const MAX_QUEUE = 2;
let current: { u: SpeechSynthesisUtterance; text: string } | null = null;
let queue: string[] = [];
let recent: { text: string; at: number } | null = null;

function utter(clean: string): void {
  const synth = window.speechSynthesis;
  const u = new SpeechSynthesisUtterance(clean);
  const prefs = usePreferences.getState();
  u.lang = 'es-CL';
  u.rate = prefs.speechRate;
  const voice = pickSpanishVoice(synth.getVoices(), prefs.voiceURI);
  if (voice) {
    u.voice = voice;
    u.lang = voice.lang;
  }
  const finished = () => {
    // Una lectura cancelada avisa tarde: solo cuenta si sigue siendo la actual.
    if (current?.u !== u) return;
    recent = { text: clean, at: Date.now() };
    current = null;
    const next = queue.shift();
    if (next) utter(next);
    else useVoice.getState().set({ speaking: false, caption: '' });
  };
  u.onstart = () => useVoice.getState().set({ speaking: true, caption: clean });
  u.onend = finished;
  u.onerror = finished;
  current = { u, text: clean };
  synth.speak(u);
}

export function speak(text: string, opts: SpeakOptions = {}): void {
  const clean = text.replace(/[*_#]/g, '').trim();
  if (!clean) return;
  useVoice.getState().set(opts.remember === false ? { caption: clean } : { lastSpoken: clean, caption: clean });
  if (!isSynthesisSupported()) return;
  const synth = window.speechSynthesis;
  // Lo mismo que se está leyendo no se reinicia.
  if (current?.text === clean && (synth.speaking || synth.pending)) return;
  if (opts.priority === 'queue') {
    if (queue.includes(clean) || (recent && recent.text === clean && Date.now() - recent.at < DEDUPE_MS)) return;
    // Mientras la persona dicta, los avisos automáticos solo quedan escritos (no se corta el micrófono).
    if (useVoice.getState().listening) return;
    if (current && (synth.speaking || synth.pending)) {
      queue.push(clean);
      if (queue.length > MAX_QUEUE) queue.shift();
      return;
    }
  }
  queue = [];
  stopListening();
  current = null;
  synth.cancel();
  utter(clean);
}

export function stopSpeaking(): void {
  queue = [];
  current = null;
  if (isSynthesisSupported()) window.speechSynthesis.cancel();
  useVoice.getState().set({ speaking: false, caption: '' });
}

export function repeatLast(): void {
  const last = useVoice.getState().lastSpoken;
  if (last) speak(last);
}

/** Respuesta de PAUSA: siempre queda escrita; se lee en voz alta si la persona lo prefiere. */
export function announce(text: string, opts: { forceSpeak?: boolean } = {}): void {
  useVoice.getState().set({ lastSpoken: text });
  if (opts.forceSpeak || usePreferences.getState().readAloud) speak(text, { priority: 'queue' });
}
