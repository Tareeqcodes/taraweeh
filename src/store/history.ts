/**
 * Plain functions that turn saved sessions into what Summary, History and
 * Revise show. No React, no storage: easy to test.
 */
import type { Session } from '../types';

const DAY = 24 * 60 * 60 * 1000;
// Fixed English names: Hermes' Intl date support differs between iOS and Android.
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Ayahs of the night's surah confirmed in a session, sorted. */
export function recitedIn(s: Session): number[] {
  const set = new Set<number>();
  for (const e of s.events) if (e.kind === 'confirmed' && e.surah === s.surah) set.add(e.ayah);
  return [...set].sort((a, b) => a - b);
}

/** Ayahs of the night's surah hinted in a session, in order, without repeats. */
export function hintedIn(s: Session): number[] {
  const seen = new Set<number>();
  const out: number[] = [];
  for (const e of s.events) if (e.kind === 'hint' && e.surah === s.surah && !seen.has(e.ayah)) out.push((seen.add(e.ayah), e.ayah));
  return out;
}

/** Number of hint events (a chain of three counts three). */
export function hintCount(s: Session): number {
  return s.events.filter((e) => e.kind === 'hint').length;
}

/** "20–30", or "20" for a single ayah, or the start ayah if nothing was recited. */
export function sessionRange(s: Session): string {
  const r = recitedIn(s);
  if (r.length === 0) return String(s.startAyah);
  const from = Math.min(s.startAyah, r[0]);
  const to = r[r.length - 1];
  return from === to ? String(from) : `${from}–${to}`;
}

export function durationMinutes(s: Session): number | null {
  return s.endedAt ? Math.max(1, Math.round((s.endedAt - s.startedAt) / 60000)) : null;
}

/** "Tonight", "Last night", a weekday within the week, else "9 Dec". */
export function nightLabel(ts: number, now = Date.now()): string {
  const days = Math.round((startOfDay(now) - startOfDay(ts)) / DAY);
  if (days <= 0) return 'Tonight';
  if (days === 1) return 'Last night';
  const d = new Date(ts);
  if (days < 7) return WEEKDAYS[d.getDay()];
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** "03:41" in 24-hour time. */
export function clockTime(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export type WeekDay = { label: string; dayStart: number; prayed: boolean; today: boolean };

/** The last seven days ending today, oldest first, and how many had a session. */
export function weekNights(sessions: readonly Session[], now = Date.now()): { days: WeekDay[]; count: number } {
  const today = startOfDay(now);
  const prayedDays = new Set(sessions.map((s) => startOfDay(s.startedAt)));
  const days: WeekDay[] = [];
  for (let i = 6; i >= 0; i--) {
    // Step by calendar day (not 24 h), so a DST change can't skip or repeat a day.
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const dayStart = d.getTime();
    days.push({
      label: WEEKDAYS[d.getDay()][0],
      dayStart,
      prayed: prayedDays.has(dayStart),
      today: i === 0,
    });
  }
  return { days, count: days.filter((d) => d.prayed).length };
}

export type Forgotten = { surah: number; ayah: number; times: number; lastAt: number };

/** Ayahs that needed a hint most often across all sessions, most first. */
export function oftenForgotten(sessions: readonly Session[], limit = 3): Forgotten[] {
  const map = new Map<string, Forgotten>();
  for (const s of sessions) {
    for (const e of s.events) {
      if (e.kind !== 'hint') continue;
      const key = `${e.surah}:${e.ayah}`;
      const f = map.get(key) ?? { surah: e.surah, ayah: e.ayah, times: 0, lastAt: 0 };
      f.times++;
      f.lastAt = Math.max(f.lastAt, s.startedAt);
      map.set(key, f);
    }
  }
  return [...map.values()].sort((a, b) => b.times - a.times || b.lastAt - a.lastAt).slice(0, limit);
}

/** "22", "22 and 28", "22, 25 and 28". */
export function listAyahs(ayahs: readonly number[]): string {
  if (ayahs.length <= 1) return ayahs.join('');
  return `${ayahs.slice(0, -1).join(', ')} and ${ayahs[ayahs.length - 1]}`;
}
