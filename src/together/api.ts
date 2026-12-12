/**
 * Together: how many are praying tahajjud now, per country. Talks to the SQL functions
 * in supabase/sql/together.sql. Reads work signed out; writes need sign-in.
 * Nothing here is used during prayer except the quiet heartbeat.
 */
import { supabase } from '../auth/supabase';
import { cityForZone, countryCodeForZone, countryName, type ZoneCity } from '../data/timezones';

/** `topSurahs` is empty unless enough people are praying there that it can't point to one person (see together.sql). */
export type CountryNow = { code: string; name: string; praying: number; topSurahs: number[] };

export type Here = ZoneCity & { tz: string; code: string };

/**
 * The city and country of this phone's time zone. No location permission
 * (build plan D2). The city stays on the phone (Fajr times); only the country
 * code is ever sent.
 */
export function hereFromTimeZone(): Here | null {
  let tz = '';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  } catch {
    return null;
  }
  const c = cityForZone(tz);
  const code = countryCodeForZone(tz);
  return c && code ? { ...c, tz, code } : null;
}

function client() {
  if (!supabase) throw new Error('Together isn’t set up in this build');
  return supabase;
}

export async function fetchPrayingNow(): Promise<CountryNow[]> {
  const { data, error } = await client().rpc('praying_now', { p_window_minutes: 3 });
  if (error) throw error;
  return ((data ?? []) as Record<string, unknown>[]).flatMap((r) => {
    const code = String(r.country);
    const name = countryName(code);
    if (!name) return [];
    return [{ code, name, praying: Number(r.praying), topSurahs: ((r.top_surahs as number[] | null) ?? []).map(Number) }];
  });
}

/** "Someone is praying in this country now." Nothing more precise than the country is sent. */
export async function heartbeat(here: Here, surah: number | null) {
  const { error } = await client().rpc('heartbeat', {
    p_country: here.code,
    p_surah: surah,
  });
  if (error) throw error;
}

export async function leavePresence() {
  const { error } = await client().rpc('leave_presence');
  if (error) throw error;
}

/** 12480 → "12,480" (no Intl needed). */
export function groupDigits(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
