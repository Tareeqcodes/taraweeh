import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Session } from '../types';
import { nightOfTime } from './encouragement';

type SessionsState = {
  /** Most recent first; capped at 50. */
  sessions: Session[];
  /** Every night prayed (see nightOfTime), latest first. Outlives the 50 sessions, for nights in a row. */
  nights: number[];
  add: (s: Session) => void;
  byId: (id: string) => Session | undefined;
};

export const useSessions = create<SessionsState>()(
  persist(
    (set, get) => ({
      sessions: [],
      nights: [],
      add: (s) => {
        const { sessions, nights } = get();
        // Sessions' own nights too, so nights from before `nights` existed are kept.
        const all = new Set([nightOfTime(s.startedAt), ...nights, ...sessions.map((x) => nightOfTime(x.startedAt))]);
        set({
          sessions: [s, ...sessions.filter((x) => x.id !== s.id)].slice(0, 50),
          nights: [...all].sort((a, b) => b - a).slice(0, 1000),
        });
      },
      byId: (id) => get().sessions.find((s) => s.id === id),
    }),
    {
      name: 'sessions',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ sessions: s.sessions, nights: s.nights }),
    },
  ),
);

/** "Continue from where you stopped": the ayah after the last confirmed one. */
export function continuePoint(sessions: Session[], ayahCountOf: (surah: number) => number) {
  const last = sessions.find((s) => s.lastConfirmedAyah !== undefined);
  if (!last || last.lastConfirmedAyah === undefined) return null;
  const surah = last.lastSurah ?? last.surah;
  const next = last.lastConfirmedAyah + 1;
  if (next > ayahCountOf(surah)) return null;
  return { surah, ayah: next };
}
