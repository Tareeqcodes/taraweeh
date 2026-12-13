import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Session, SessionEvent } from '../types';
import { nightOfTime } from './encouragement';

const MAX_SESSIONS = 50;
/**
 * Android can't read back a saved item of more than about 2 MB: every night
 * would be lost at once. Well under that, the oldest details go instead.
 */
const MAX_CHARS = 700_000;

type SessionsState = {
  /** Most recent first; at most 50, fewer if they are very long. */
  sessions: Session[];
  /** Every night prayed (see nightOfTime), latest first. Outlives the sessions, for nights in a row. */
  nights: number[];
  add: (s: Session) => void;
  byId: (id: string) => Session | undefined;
};

/** Earlier versions saved an entry every second: keep one for each ayah in a row. */
export function compact(s: Session): Session {
  const events: SessionEvent[] = [];
  for (const e of s.events) {
    const last = events.at(-1);
    if (e.kind === 'confirmed' && last?.kind === 'confirmed' && last.surah === e.surah && last.ayah === e.ayah) events[events.length - 1] = { ...e, t: last.t };
    else events.push(e);
  }
  return { ...s, events };
}

/** The latest sessions that can safely be saved together (always the newest). */
export function keepable(sessions: readonly Session[], maxChars = MAX_CHARS): Session[] {
  let chars = 0;
  const out: Session[] = [];
  for (const s of sessions.slice(0, MAX_SESSIONS)) {
    chars += JSON.stringify(s).length;
    if (out.length > 0 && chars > maxChars) break;
    out.push(s);
  }
  return out;
}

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
          sessions: keepable([compact(s), ...sessions.filter((x) => x.id !== s.id)]),
          nights: [...all].sort((a, b) => b - a).slice(0, 1000),
        });
      },
      byId: (id) => get().sessions.find((s) => s.id === id),
    }),
    {
      name: 'sessions',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ sessions: s.sessions, nights: s.nights }),
      // v1: one entry per ayah instead of one per second.
      version: 1,
      migrate: (saved, version) => {
        const old = saved as Pick<SessionsState, 'sessions' | 'nights'>;
        return (version < 1 ? { ...old, sessions: keepable((old.sessions ?? []).map(compact)) } : old) as SessionsState;
      },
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
