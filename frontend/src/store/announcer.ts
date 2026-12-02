import { create } from 'zustand';

/** Mensajes para lectores de pantalla (ARIA live) y alertas visuales. */
interface AnnouncerState {
  polite: string;
  alert: { id: number; text: string; tone: 'info' | 'warning' | 'danger' | 'success' } | null;
  say: (text: string) => void;
  raise: (text: string, tone?: 'info' | 'warning' | 'danger' | 'success') => void;
  dismiss: () => void;
}

export const useAnnouncer = create<AnnouncerState>()((set) => ({
  polite: '',
  alert: null,
  // El sufijo invisible fuerza a los lectores de pantalla a repetir mensajes idénticos.
  say: (text) => set((s) => ({ polite: s.polite.endsWith(' ') ? text : `${text} ` })),
  raise: (text, tone = 'info') => set({ alert: { id: Date.now(), text, tone } }),
  dismiss: () => set({ alert: null }),
}));
