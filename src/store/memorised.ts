/**
 * "Memorised" surahs (build plan D6): worked out from what the user has
 * actually recited in prayer, plus a manual mark / unmark that always wins.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Session } from '../types';

type MemorisedState = {
  /** Manual overrides by surah: true = memorised, false = not. Absent = automatic. */
  manual: Record<number, boolean>;
  setManual: (surah: number, value: boolean | null) => void;
};

export const useMemorised = create<MemorisedState>()(
  persist(
    (set, get) => ({
      manual: {},
      setManual: (surah, value) => {
        const next = { ...get().manual };
        if (value === null) delete next[surah];
        else next[surah] = value;
        set({ manual: next });
      },
    }),
    {
      name: 'memorised',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ manual: s.manual }),
    },
  ),
);

/** Ayahs of `surah` confirmed in any session (recited from memory, hinted or not). */
export function recitedAyahs(sessions: readonly Session[], surah: number): Set<number> {
  const out = new Set<number>();
  for (const s of sessions) {
    if (s.surah !== surah) continue;
    for (const e of s.events) if (e.kind === 'confirmed' && e.surah === surah) out.add(e.ayah);
  }
  return out;
}

/** Ayahs confirmed in the most recent session of `surah` ("Last night" in the ayah grid). */
export function lastSessionAyahs(sessions: readonly Session[], surah: number): Set<number> {
  const last = sessions.find((s) => s.surah === surah);
  return last ? recitedAyahs([last], surah) : new Set();
}

export type MemorisedStatus =
  | { kind: 'none' }
  | { kind: 'full' }
  /** Recited part of it: the span from the first to the last recited ayah. */
  | { kind: 'partial'; from: number; to: number };

/** Below this many recited ayahs a surah isn't counted as memorised automatically. */
const AUTO_MIN_AYAHS = 3;

export function memorisedStatus(
  surah: number,
  ayahCount: number,
  sessions: readonly Session[],
  manual: Record<number, boolean>,
): MemorisedStatus {
  const m = manual[surah];
  if (m === false) return { kind: 'none' };
  if (m === true) return { kind: 'full' };
  const recited = recitedAyahs(sessions, surah);
  if (recited.size < Math.min(AUTO_MIN_AYAHS, ayahCount)) return { kind: 'none' };
  const from = Math.min(...recited);
  const to = Math.max(...recited);
  return from === 1 && to === ayahCount ? { kind: 'full' } : { kind: 'partial', from, to };
}
