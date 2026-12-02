import type { ProductResult } from '@pausa/shared';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** Carro de la tienda de práctica VITRINA+ (ficticio, solo en esta pestaña). */
interface CartState {
  items: { product: ProductResult; qty: number }[];
  add: (p: ProductResult) => void;
  setQty: (id: string, qty: number) => void;
  remove: (id: string) => void;
  clear: () => void;
}

export const useVitrinaCart = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      add: (p) =>
        set((s) => {
          const found = s.items.find((i) => i.product.id === p.id);
          return { items: found ? s.items.map((i) => (i.product.id === p.id ? { ...i, qty: i.qty + 1 } : i)) : [...s.items, { product: p, qty: 1 }] };
        }),
      setQty: (id, qty) => set((s) => ({ items: s.items.map((i) => (i.product.id === id ? { ...i, qty: Math.max(1, Math.min(9, qty)) } : i)) })),
      remove: (id) => set((s) => ({ items: s.items.filter((i) => i.product.id !== id) })),
      clear: () => set({ items: [] }),
    }),
    { name: 'vitrina-cart', storage: createJSONStorage(() => sessionStorage) },
  ),
);
