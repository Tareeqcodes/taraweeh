/**
 * The tahajjud alarm the user set on the Alarm tab. The real, native alarm is
 * (re)scheduled from this by src/alarm/schedule.ts.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type AlarmSettings = {
  enabled: boolean;
  /** Wake-up time; null until first set (then it defaults to an hour before Fajr). */
  hour: number | null;
  minute: number | null;
  /** Show how many are praying now on the full-screen alarm. */
  prayingNow: boolean;
  /** "A moment for wudu" after "I'm awake". */
  wudu: boolean;
  /** Ring with the recitation the app suggests (Al-Isra 17:79) instead of the default sound. */
  recitation: boolean;
  /** Id of the native alarm currently scheduled, if any. */
  nativeId: string | null;
  /** Whose voice the scheduled alarm recites in; null for the default sound. */
  reciter: number | null;
};

type AlarmState = AlarmSettings & { set: (patch: Partial<AlarmSettings>) => void };

export const useAlarm = create<AlarmState>()(
  persist(
    (set) => ({
      enabled: false,
      hour: null,
      minute: null,
      prayingNow: true,
      wudu: true,
      recitation: true,
      nativeId: null,
      reciter: null,
      set: (patch) => set(patch),
    }),
    { name: 'alarm', storage: createJSONStorage(() => AsyncStorage) },
  ),
);

/** The recitation the alarm wakes with: Al-Isra 17:79, the ayah about rising at night for tahajjud. */
export const WAKE_AYAH = { surah: 17, ayah: 79 } as const;
