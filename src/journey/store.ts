/** The user's goal and what they said about Ramadan. Stays on this phone. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useMinute, usePlace } from '../prayer/place';
import { nightOfTime } from '../store/encouragement';
import type { Goal } from './goal';
import { askFirstFast, type Answers } from './ramadan';

type JourneyState = {
  goal: Goal | null;
  ramadans: Answers;
  /** The night they answered "Not announced yet": ask again the next one. */
  later: number | null;
  setGoal: (goal: Omit<Goal, 'since'>) => void;
  setFirstFast: (year: number, day: number) => void;
  setNights: (year: number, nights: 29 | 30) => void;
  askLater: () => void;
};

export const useJourney = create<JourneyState>()(
  persist(
    (set, get) => ({
      goal: null,
      ramadans: {},
      later: null,
      setGoal: (goal) => set({ goal: { ...goal, since: nightOfTime(Date.now()) } }),
      setFirstFast: (year, day) => set({ ramadans: { ...get().ramadans, [year]: { firstFast: day } } }),
      setNights: (year, nights) => set({ ramadans: { ...get().ramadans, [year]: { ...get().ramadans[year], nights } } }),
      askLater: () => set({ later: nightOfTime(Date.now()) }),
    }),
    { name: 'journey', storage: createJSONStorage(() => AsyncStorage) },
  ),
);

/** Tonight's running number, moving on by itself at noon. */
export function useTonightNumber(): number {
  return nightOfTime(useMinute().getTime());
}

/** The "When is your first fast?" question, when it's time to ask. */
export function useFirstFastQuestion() {
  const night = useTonightNumber();
  const { ramadans, later } = useJourney();
  const ask = askFirstFast(night, ramadans, usePlace()?.country ?? null);
  // Not before the saved answer (if any) has been read, or it would be asked again at every launch.
  return ask && later !== night && useJourney.persist.hasHydrated() ? ask : null;
}
