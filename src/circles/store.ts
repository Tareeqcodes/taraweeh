/** The user's circles as last seen, so they show at once and without internet. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Circle } from './api';

type CirclesState = {
  circles: Circle[];
  /** Nights (see nightOfTime) on which they said "Not now" to a circle's alarm, or woke the others. */
  notNow: Record<string, number>;
  woke: Record<string, number>;
};

export const useCircles = create<CirclesState>()(
  persist((): CirclesState => ({ circles: [], notNow: {}, woke: {} }), {
    name: 'circles',
    storage: createJSONStorage(() => AsyncStorage),
  }),
);

export const useCircle = (id: string | undefined): Circle | undefined => useCircles((x) => x.circles.find((c) => c.id === id));
