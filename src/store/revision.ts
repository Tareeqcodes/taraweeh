import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { RevisionItem } from '../types';

type RevisionState = {
  items: RevisionItem[];
  add: (surah: number, ayah: number) => void;
  remove: (surah: number, ayah: number) => void;
};

export const useRevision = create<RevisionState>()(
  persist(
    (set, get) => ({
      items: [],
      add: (surah, ayah) => {
        const items = get().items;
        const i = items.findIndex((x) => x.surah === surah && x.ayah === ayah);
        if (i >= 0) {
          const copy = [...items];
          copy[i] = { ...copy[i], hintCount: copy[i].hintCount + 1, addedAt: Date.now() };
          set({ items: copy });
        } else {
          set({ items: [...items, { surah, ayah, addedAt: Date.now(), hintCount: 1 }] });
        }
      },
      remove: (surah, ayah) => set({ items: get().items.filter((x) => !(x.surah === surah && x.ayah === ayah)) }),
    }),
    {
      name: 'revision',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ items: s.items }),
    },
  ),
);
