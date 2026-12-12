/**
 * Keeps downloaded hint audio under AUDIO_CAP_BYTES. The surahs used longest
 * ago go first ("used" = prepared, prayed or followed into, by any session or
 * this store), and never tonight's surah, the alarm's Al-Isra or anything the
 * caller is using right now. A removed surah simply downloads again when it's
 * next needed.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useSessions } from '../store/sessions';
import { useSettings } from '../store/settings';
import { useTonight } from '../store/tonight';

export const AUDIO_CAP_BYTES = 200 * 1024 * 1024;
/** The alarm recites from Al-Isra (17:79): keep the current voice's copy. */
const ALARM_SURAH = 17;

type UsageState = { used: Record<string, number>; touch: (reciter: number, surah: number) => void };

const key = (reciter: number, surah: number) => `${reciter}/${surah}`;

export const useAudioUsage = create<UsageState>()(
  persist(
    (set) => ({
      used: {},
      touch: (reciter, surah) => set((s) => ({ used: { ...s.used, [key(reciter, surah)]: Date.now() } })),
    }),
    { name: 'audio-usage', storage: createJSONStorage(() => AsyncStorage), partialize: (s) => ({ used: s.used }) },
  ),
);

export function touchAudio(reciter: number, surah: number) {
  if (surah > 0) useAudioUsage.getState().touch(reciter, surah);
}

function sizeOf(d: Directory): number {
  return d.list().reduce((n, x) => n + (x instanceof Directory ? sizeOf(x) : ((x as File).size ?? 0)), 0);
}

/** Remove least recently used surahs' audio until under the cap. Returns bytes freed. Never throws. */
export function enforceAudioCap(keep: { reciter: number; surah: number }[] = [], cap = AUDIO_CAP_BYTES): number {
  try {
    const root = new Directory(Paths.document, 'audio');
    if (!root.exists) return 0;
    const reciter = useSettings.getState().reciter;
    const tonight = useTonight.getState().surah;
    const protect = new Set([key(reciter, ALARM_SURAH), ...keep.map((k) => key(k.reciter, k.surah))]);
    if (tonight) protect.add(key(reciter, tonight));

    // Last use: this store, or the latest session that recited the surah (any voice).
    const lastSession = new Map<number, number>();
    for (const s of useSessions.getState().sessions) {
      const at = s.endedAt ?? s.startedAt;
      for (const n of [s.surah, s.lastSurah]) if (n) lastSession.set(n, Math.max(lastSession.get(n) ?? 0, at));
    }
    const used = useAudioUsage.getState().used;

    const dirs: { k: string; dir: Directory; bytes: number; at: number }[] = [];
    for (const r of root.list()) {
      if (!(r instanceof Directory)) continue;
      for (const d of r.list()) {
        if (!(d instanceof Directory)) continue;
        const k = `${r.name}/${d.name}`;
        dirs.push({ k, dir: d, bytes: sizeOf(d), at: Math.max(used[k] ?? 0, lastSession.get(Number(d.name)) ?? 0) });
      }
    }
    let total = dirs.reduce((n, x) => n + x.bytes, 0);
    let freed = 0;
    for (const x of dirs.filter((x) => !protect.has(x.k)).sort((a, b) => a.at - b.at)) {
      if (total <= cap) break;
      x.dir.delete();
      total -= x.bytes;
      freed += x.bytes;
    }
    return freed;
  } catch (e) {
    console.warn('audio cap check failed', e);
    return 0;
  }
}
