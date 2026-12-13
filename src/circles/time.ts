/** When a circle's alarm rings on this phone. Plain functions, no React. */
import { alarmBeforeFajr, clock, nextFajr, nightOf, type Place } from '../prayer/fajr';
import type { CircleAlarm } from './api';

type When = { kind: 'fajr'; minutes: number } | { kind: 'fixed'; time: string };

/** The clock time here; null for "before Fajr" with no place to work Fajr out for. */
export function alarmTimeHere(a: When, place: Place | null, now = new Date()): { hour: number; minute: number } | null {
  if (a.kind === 'fixed') {
    const [hour, minute] = a.time.split(':').map(Number);
    return { hour, minute };
  }
  return place ? alarmBeforeFajr(place, a.minutes, now) : null;
}

export const timeLabel = (t: { hour: number; minute: number } | null): string =>
  t ? `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}` : '--:--';

/** "1 hour before Fajr", "Every night at 04:30". */
export function whenLabel(a: When | CircleAlarm): string {
  if (a.kind === 'fixed') return 'The same time for everyone';
  const named: Record<number, string> = { 30: 'Half an hour', 60: '1 hour', 90: '1½ hours', 120: '2 hours' };
  return `${named[a.minutes] ?? `${a.minutes} minutes`} before Fajr`;
}

const utcMinutes = (d: Date) => d.getUTCHours() * 60 + d.getUTCMinutes();

/** When this person may be woken by their circle: the last third of their night, until Fajr. */
export function wakeHours(place: Place, now = new Date()): { from: number; until: number; fajr: string } {
  const night = nightOf(place, now);
  return { from: utcMinutes(night.lastThird), until: utcMinutes(night.fajr), fajr: clock(nextFajr(place, now)) };
}

/** Is it the last third of the night here? */
export function inLastThird(place: Place, now = new Date()): boolean {
  const night = nightOf(place, now);
  return now >= night.lastThird && now < night.fajr;
}

/** Praying or waking now means being up for tahajjud (the second half of the night), not simply awake in the evening. */
export function countsAsUp(place: Place | null, now = new Date()): boolean {
  if (!place) return now.getHours() < 6;
  const night = nightOf(place, now);
  return now.getTime() >= (night.maghrib.getTime() + night.fajr.getTime()) / 2;
}
