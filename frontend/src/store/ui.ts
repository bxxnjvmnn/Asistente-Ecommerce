import type { ProductResult } from '@pausa/shared';
import { create } from 'zustand';

interface UiState {
  details: ProductResult | null;
  buy: ProductResult | null;
  openDetails: (p: ProductResult) => void;
  openBuy: (p: ProductResult) => void;
  close: () => void;
}

export const useUi = create<UiState>()((set) => ({
  details: null,
  buy: null,
  openDetails: (details) => set({ details, buy: null }),
  openBuy: (buy) => set({ buy, details: null }),
  close: () => set({ details: null, buy: null }),
}));
