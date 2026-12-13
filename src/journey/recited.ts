/**
 * Every ayah the user has recited in prayer, and the last night they did.
 * Sessions keep only the latest 50 prayers; a goal can run longer than that.
 * Private: it stays on this phone.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { nightOfTime } from '../store/encouragement';
import { useSessions } from '../store/sessions';
import type { Session } from '../types';

/** For each surah, the last night each ayah was recited (index 0 = ayah 1; 0 = never). See nightOfTime. */
export type Recited = Record<number, number[]>;

/** `recited` with the ayahs of some sessions added. */
export function withSessions(recited: Recited, sessions: readonly Session[]): Recited {
  const out = { ...recited };
  const copied = new Set<number>();
  for (const s of sessions) {
    const night = nightOfTime(s.startedAt);
    for (const e of s.events) {
      if (e.kind !== 'confirmed') continue;
      if (!copied.has(e.surah)) {
        out[e.surah] = [...(out[e.surah] ?? [])];
        copied.add(e.surah);
      }
      const row = out[e.surah];
      while (row.length < e.ayah) row.push(0);
      row[e.ayah - 1] = Math.max(row[e.ayah - 1], night);
    }
  }
  return out;
}

type RecitedState = { recited: Recited };

export const useRecited = create<RecitedState>()(
  persist((): RecitedState => ({ recited: {} }), { name: 'recited', storage: createJSONStorage(() => AsyncStorage) }),
);

/** Follow the saved nights: adds what earlier versions saved, then every new prayer. Call once at app start. */
export function keepRecited(): () => void {
  const add = (sessions: readonly Session[]) => useRecited.setState((x) => ({ recited: withSessions(x.recited, sessions) }));
  const start = () => {
    if (useRecited.persist.hasHydrated() && useSessions.persist.hasHydrated()) add(useSessions.getState().sessions);
  };
  const a = useRecited.persist.onFinishHydration(start);
  const b = useSessions.persist.onFinishHydration(start);
  start();
  const c = useSessions.subscribe((now, before) => {
    if (now.sessions !== before.sessions && now.sessions[0] !== before.sessions[0]) add(now.sessions.slice(0, 1));
  });
  return () => {
    a();
    b();
    c();
  };
}
