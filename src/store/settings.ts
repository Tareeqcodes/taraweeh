import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { DEFAULT_RECITER } from '../data/reciters';
import type { Settings } from '../types';

type SettingsState = Settings & {
  onboarded: boolean;
  set: (patch: Partial<Settings & { onboarded: boolean }>) => void;
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      appearance: 'system',
      hintDelayMs: 3000,
      reciter: DEFAULT_RECITER,
      volume: 1,
      hapticTick: true,
      endAfterSilenceMs: 3 * 60 * 1000,
      dimScreen: true,
      showOnMap: false,
      place: null,
      onboarded: false,
      set: (patch) => set(patch),
    }),
    {
      name: 'settings',
      storage: createJSONStorage(() => AsyncStorage),
      // v1: "Show me on the map" became opt-in, so earlier saved defaults are switched off.
      version: 1,
      migrate: (saved, version) => (version < 1 ? { ...(saved as object), showOnMap: false } : saved) as SettingsState,
    },
  ),
);
