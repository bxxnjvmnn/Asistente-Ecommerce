import type { ProductResult } from '@pausa/shared';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export const MAX_COMPARE = 3;

export interface SavedComparison {
  id: string;
  name: string;
  savedAt: string;
  products: ProductResult[];
}

interface CompareState {
  items: ProductResult[];
  saved: SavedComparison[];
  toggle: (p: ProductResult) => { added: boolean; full: boolean };
  remove: (id: string) => void;
  clear: () => void;
  setItems: (items: ProductResult[]) => void;
  save: (name: string) => void;
  deleteSaved: (id: string) => void;
}

/** Comparaciones: datos públicos de productos (no sensibles), guardados en este navegador. */
export const useCompare = create<CompareState>()(
  persist(
    (set, get) => ({
      items: [],
      saved: [],
      toggle: (p) => {
        const { items } = get();
        if (items.some((x) => x.id === p.id)) {
          set({ items: items.filter((x) => x.id !== p.id) });
          return { added: false, full: false };
        }
        if (items.length >= MAX_COMPARE) return { added: false, full: true };
        set({ items: [...items, p] });
        return { added: true, full: false };
      },
      remove: (id) => set((s) => ({ items: s.items.filter((x) => x.id !== id) })),
      clear: () => set({ items: [] }),
      setItems: (items) => set({ items: items.slice(0, MAX_COMPARE) }),
      save: (name) =>
        set((s) => ({
          saved: [{ id: crypto.randomUUID(), name: name.slice(0, 80) || 'Mi comparación', savedAt: new Date().toISOString(), products: s.items }, ...s.saved].slice(0, 10),
        })),
      deleteSaved: (id) => set((s) => ({ saved: s.saved.filter((x) => x.id !== id) })),
    }),
    { name: 'pausa-compare', storage: createJSONStorage(() => localStorage), partialize: (s) => ({ items: s.items, saved: s.saved }) },
  ),
);
