/** Per-country "praying now", refreshed every minute while the screen is in view. */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { isAuthConfigured } from '../auth/useAuth';
import { fetchPrayingNow, type CountryNow } from './api';

const REFRESH_MS = 60_000;

export type PrayingNow = { countries: CountryNow[] | null; failed: boolean; refresh: () => void };

export function usePrayingNow(): PrayingNow {
  const [countries, setCountries] = useState<CountryNow[] | null>(null);
  const [failed, setFailed] = useState(!isAuthConfigured());
  const [tick, setTick] = useState(0);

  useFocusEffect(
    useCallback(() => {
      if (!isAuthConfigured()) return;
      let live = true;
      const load = () =>
        fetchPrayingNow().then(
          (c) => {
            if (!live) return;
            setCountries(c);
            setFailed(false);
          },
          () => live && setFailed(true),
        );
      void load();
      const id = setInterval(load, REFRESH_MS);
      return () => {
        live = false;
        clearInterval(id);
      };
      // `tick` is only there so "Try again" re-runs this effect.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tick]),
  );

  return { countries, failed, refresh: () => setTick((t) => t + 1) };
}
