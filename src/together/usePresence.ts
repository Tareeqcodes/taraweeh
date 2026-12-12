/**
 * While the prayer screen is open, tell Together "someone is praying in this
 * country" once a minute, if the user is signed in and "Show me on the map" is on.
 * Best effort only: prayer never waits for it and offline is fine.
 */
import { useEffect } from 'react';
import { useAuth } from '../auth/useAuth';
import { useSettings } from '../store/settings';
import { heartbeat, hereFromTimeZone, leavePresence } from './api';

const EVERY_MS = 60_000;

export function usePresence(surah: number) {
  const signedIn = useAuth((s) => s.profile !== null);
  const show = useSettings((s) => s.showOnMap);

  useEffect(() => {
    if (!signedIn || !show) return;
    const here = hereFromTimeZone();
    if (!here) return;
    const beat = () => void heartbeat(here, Number.isFinite(surah) && surah > 0 ? surah : null).catch(() => {});
    beat();
    const id = setInterval(beat, EVERY_MS);
    return () => {
      clearInterval(id);
      void leavePresence().catch(() => {});
    };
  }, [signedIn, show, surah]);
}
