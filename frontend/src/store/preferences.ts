import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useCompare } from './compare';

/**
 * PAUSA Access. Solo preferencias de uso (no datos de salud ni diagnósticos).
 * Se guardan en LocalStorage y pueden borrarse en cualquier momento.
 */
export interface Preferences {
  // Ver con mayor facilidad
  fontScale: 1 | 1.25 | 1.5;
  highContrast: boolean;
  readAloud: boolean;
  largeButtons: boolean;
  readableFont: boolean;
  // Comprender mejor las instrucciones
  simpleLanguage: boolean;
  oneStepAtATime: boolean;
  fewerOptions: boolean;
  repeatInstructions: boolean;
  briefExamples: boolean;
  // Utilizar sin escuchar
  transcripts: boolean;
  visualAlerts: boolean;
  // Utilizar sin escribir demasiado
  voiceSearch: boolean;
  quickButtons: boolean;
  keyboardShortcuts: boolean;
  // Acompañamiento paso a paso
  stepByStep: boolean;
  confirmations: boolean;
  // Otros
  reduceMotion: boolean;
  speechRate: number;
  voiceURI: string | null;
  preferHomeDelivery: boolean;
  profileChosen: boolean;
  /** La persona leyó y aceptó cómo funciona el dictado por voz (se puede retirar). */
  voiceConsent: boolean;
}

export const DEFAULT_PREFERENCES: Preferences = {
  fontScale: 1,
  highContrast: false,
  readAloud: false,
  largeButtons: false,
  readableFont: false,
  simpleLanguage: false,
  oneStepAtATime: false,
  fewerOptions: false,
  repeatInstructions: false,
  briefExamples: true,
  transcripts: true,
  visualAlerts: false,
  voiceSearch: true,
  quickButtons: true,
  keyboardShortcuts: false,
  stepByStep: true,
  confirmations: true,
  reduceMotion: false,
  speechRate: 0.95,
  voiceURI: null,
  preferHomeDelivery: false,
  profileChosen: false,
  voiceConsent: false,
};

export type ProfileId = 'see' | 'understand' | 'noHearing' | 'lessTyping' | 'stepByStep';

/** "¿Cómo prefieres utilizar PAUSA?" — perfiles combinables, sin preguntar por discapacidades. */
export const PROFILES: { id: ProfileId; title: string; description: string; apply: Partial<Preferences> }[] = [
  { id: 'see', title: 'Ver con mayor facilidad', description: 'Letras más grandes, alto contraste, botones grandes y lectura en voz alta.', apply: { fontScale: 1.25, highContrast: true, largeButtons: true, readAloud: true, readableFont: true } },
  { id: 'understand', title: 'Comprender mejor las instrucciones', description: 'Lenguaje sencillo, una instrucción a la vez, menos opciones, repetición y ejemplos breves.', apply: { simpleLanguage: true, oneStepAtATime: true, fewerOptions: true, repeatInstructions: true, briefExamples: true } },
  { id: 'noHearing', title: 'Utilizar sin escuchar', description: 'Todo por escrito: transcripciones, instrucciones escritas y alertas visuales.', apply: { transcripts: true, visualAlerts: true, readAloud: false } },
  { id: 'lessTyping', title: 'Utilizar sin escribir demasiado', description: 'Buscar hablando (micrófono), botones de acceso rápido y atajos de teclado.', apply: { voiceSearch: true, quickButtons: true, keyboardShortcuts: true } },
  { id: 'stepByStep', title: 'Recibir acompañamiento paso a paso', description: 'Instrucciones en orden, indicador de progreso, confirmaciones y opción de regresar.', apply: { stepByStep: true, confirmations: true, oneStepAtATime: true } },
];

interface PreferencesState extends Preferences {
  set: (patch: Partial<Preferences>) => void;
  applyProfile: (id: ProfileId) => void;
  reset: () => void;
}

export const usePreferences = create<PreferencesState>()(
  persist(
    (set) => ({
      ...DEFAULT_PREFERENCES,
      set: (patch) => set(patch),
      applyProfile: (id) => {
        const p = PROFILES.find((x) => x.id === id);
        if (p) set({ ...p.apply, profileChosen: true });
      },
      reset: () => set({ ...DEFAULT_PREFERENCES }),
    }),
    {
      name: 'pausa-preferences',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => {
        const { set: _s, applyProfile: _a, reset: _r, ...prefs } = s;
        return prefs;
      },
    },
  ),
);

/** Borra todo lo que PAUSA guardó en este navegador. */
export function clearStoredData(): void {
  for (const k of ['pausa-preferences', 'pausa-compare', 'pausa-guide', 'vitrina-cart']) {
    localStorage.removeItem(k);
    sessionStorage.removeItem(k);
  }
  usePreferences.getState().reset();
  useCompare.setState({ items: [], saved: [] });
}
