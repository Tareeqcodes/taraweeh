/**
 * Tonight's recitation, as chosen on Home: the surah and the ayah to start
 * from, or ANY_SURAH (0) to let the app find it from the recitation. Until the
 * user picks, Home suggests where they stopped last time.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { ANY_SURAH } from '../engine/SessionEngine';

export { ANY_SURAH };

type TonightState = {
  surah: number | null;
  ayah: number;
  choose: (surah: number, ayah?: number) => void;
  setAyah: (ayah: number) => void;
  /** No surah chosen: the app finds it as the user recites. */
  chooseAny: () => void;
};

export const useTonight = create<TonightState>()(
  persist(
    (set) => ({
      surah: null,
      ayah: 1,
      choose: (surah, ayah = 1) => set({ surah, ayah }),
      setAyah: (ayah) => set({ ayah }),
      chooseAny: () => set({ surah: ANY_SURAH, ayah: 1 }),
    }),
    { name: 'tonight', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
