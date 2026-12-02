import type { HealthResponse } from '@pausa/shared';
import { create } from 'zustand';
import { getHealth } from '../services/api';

interface HealthState {
  health: HealthResponse | null;
  offline: boolean;
  load: () => Promise<void>;
}

export const useHealth = create<HealthState>()((set) => ({
  health: null,
  offline: false,
  load: async () => {
    try {
      set({ health: await getHealth(), offline: false });
    } catch {
      set({ offline: true });
    }
  },
}));
