/**
 * Where to calculate Fajr for. The phone's approximate location (rounded to
 * about 1 km, never sent anywhere) when allowed; otherwise the city of the
 * phone's time zone, which needs no permission but can be 10+ minutes off.
 */
import { useEffect, useState } from 'react';
import { countryCodeForZone } from '../data/timezones';
import { useSettings } from '../store/settings';
import { hereFromTimeZone } from '../together/api';
import { getLocation } from '../ui/optionalNative';
import { clock, nextFajr, type Place } from './fajr';

function timeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  } catch {
    return '';
  }
}

export function timeZonePlace(): Place | null {
  const here = hereFromTimeZone();
  return here ? { lat: here.lat, lng: here.lng, country: countryCodeForZone(here.tz), source: 'timezone' } : null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Refresh the saved place from the phone's approximate location.
 * `ask`: show the permission prompt if it hasn't been answered yet.
 * Resolves to the place in use afterwards (possibly the time-zone fallback).
 */
export async function refreshPlace({ ask }: { ask: boolean }): Promise<Place | null> {
  const L = getLocation();
  const fallback = useSettings.getState().place ?? timeZonePlace();
  if (!L) return fallback;
  try {
    let perm = await L.getForegroundPermissionsAsync();
    if (!perm.granted && ask && perm.canAskAgain) perm = await L.requestForegroundPermissionsAsync();
    if (!perm.granted) return fallback;
    const pos =
      (await L.getLastKnownPositionAsync({ maxAge: 7 * 24 * 3600 * 1000 })) ??
      (await L.getCurrentPositionAsync({ accuracy: L.Accuracy.Lowest }));
    const place: Place = {
      lat: round2(pos.coords.latitude),
      lng: round2(pos.coords.longitude),
      country: countryCodeForZone(timeZone()),
      source: 'location',
    };
    useSettings.getState().set({ place });
    return place;
  } catch {
    return fallback;
  }
}

/** The place Fajr is calculated for right now. */
export function usePlace(): Place | null {
  const saved = useSettings((s) => s.place);
  const [tz] = useState(timeZonePlace);
  return saved ?? tz;
}

/** A Date that moves on every minute, for clocks and "next Fajr". */
export function useMinute(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** The next Fajr and its clock label ("04:42"), or null with no place at all. */
export function useNextFajr(): { at: Date; label: string; place: Place } | null {
  const place = usePlace();
  const now = useMinute();
  if (!place) return null;
  const at = nextFajr(place, now);
  return { at, label: clock(at), place };
}
