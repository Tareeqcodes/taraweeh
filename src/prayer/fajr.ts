/**
 * Fajr time for Home and the alarm, with the adhan library (MIT). Pure, so it
 * is unit-tested. The calculation method follows the country, the way local
 * mosques and timetables usually do; everywhere else gets Muslim World League.
 */
import { CalculationMethod, Coordinates, HighLatitudeRule, PrayerTimes, type CalculationParameters } from 'adhan';

export type Place = {
  lat: number;
  lng: number;
  /** ISO country code, for the calculation method. */
  country: string | null;
  /** 'location': the phone's approximate position. 'timezone': the city of its time zone. */
  source: 'location' | 'timezone';
};

const BY_COUNTRY: Record<string, () => CalculationParameters> = {
  SA: CalculationMethod.UmmAlQura,
  YE: CalculationMethod.UmmAlQura,
  AE: CalculationMethod.Dubai,
  OM: CalculationMethod.Dubai,
  BH: CalculationMethod.Dubai,
  KW: CalculationMethod.Kuwait,
  QA: CalculationMethod.Qatar,
  EG: CalculationMethod.Egyptian,
  SD: CalculationMethod.Egyptian,
  LY: CalculationMethod.Egyptian,
  SY: CalculationMethod.Egyptian,
  LB: CalculationMethod.Egyptian,
  IQ: CalculationMethod.Egyptian,
  JO: CalculationMethod.Egyptian,
  PS: CalculationMethod.Egyptian,
  PK: CalculationMethod.Karachi,
  IN: CalculationMethod.Karachi,
  BD: CalculationMethod.Karachi,
  AF: CalculationMethod.Karachi,
  US: CalculationMethod.NorthAmerica,
  CA: CalculationMethod.NorthAmerica,
  SG: CalculationMethod.Singapore,
  MY: CalculationMethod.Singapore,
  ID: CalculationMethod.Singapore,
  BN: CalculationMethod.Singapore,
  TR: CalculationMethod.Turkey,
  IR: CalculationMethod.Tehran,
};

export function methodFor(country: string | null): CalculationParameters {
  return (BY_COUNTRY[country ?? ''] ?? CalculationMethod.MuslimWorldLeague)();
}

export function fajrOn(place: Place, day: Date): Date {
  const coords = new Coordinates(place.lat, place.lng);
  const params = methodFor(place.country);
  params.highLatitudeRule = HighLatitudeRule.recommended(coords);
  return new PrayerTimes(coords, day, params).fajr;
}

/** The next Fajr after `now`: today's if it is still ahead, else tomorrow's. */
export function nextFajr(place: Place, now = new Date()): Date {
  const today = fajrOn(place, now);
  if (today.getTime() > now.getTime()) return today;
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12);
  return fajrOn(place, tomorrow);
}

/** The next time the clock shows hour:minute (today if still ahead, else tomorrow). */
export function nextClockTime(hour: number, minute: number, now = new Date()): Date {
  const t = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0, 0);
  if (t.getTime() <= now.getTime()) t.setDate(t.getDate() + 1);
  return t;
}

/**
 * How many minutes an alarm at hour:minute rings before the Fajr that follows
 * it. Null if that Fajr is more than 12 hours away (an evening alarm).
 */
export function minutesBeforeFajr(place: Place, hour: number, minute: number, now = new Date()): number | null {
  const ring = nextClockTime(hour, minute, now);
  const fajr = nextFajr(place, ring);
  const mins = Math.round((fajr.getTime() - ring.getTime()) / 60000);
  return mins >= 0 && mins <= 12 * 60 ? mins : null;
}

/** "04:42" in local time, no Intl needed. */
export function clock(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** An alarm `minutes` before the next Fajr, rounded down to 5 minutes. */
export function alarmBeforeFajr(place: Place, minutes: number, now = new Date()): { hour: number; minute: number } {
  const t = new Date(nextFajr(place, now).getTime() - minutes * 60000);
  const m = t.getHours() * 60 + t.getMinutes();
  const rounded = Math.floor(m / 5) * 5;
  return { hour: Math.floor(rounded / 60), minute: rounded % 60 };
}

export function maghribOn(place: Place, day: Date): Date {
  const coords = new Coordinates(place.lat, place.lng);
  const params = methodFor(place.country);
  params.highLatitudeRule = HighLatitudeRule.recommended(coords);
  return new PrayerTimes(coords, day, params).maghrib;
}

/** Tonight, for Home's arc: from the Maghrib before the next Fajr to that Fajr. */
export type Night = { maghrib: Date; fajr: Date; lastThird: Date };

export function nightOf(place: Place, now = new Date()): Night {
  const fajr = nextFajr(place, now);
  const maghrib = maghribOn(place, new Date(fajr.getFullYear(), fajr.getMonth(), fajr.getDate() - 1, 12));
  const lastThird = new Date(fajr.getTime() - (fajr.getTime() - maghrib.getTime()) / 3);
  return { maghrib, fajr, lastThird };
}

/** How far through the night `t` is, 0 (Maghrib or earlier) to 1 (Fajr). */
export function nightProgress(night: Night, t: Date): number {
  const span = night.fajr.getTime() - night.maghrib.getTime();
  return Math.min(1, Math.max(0, (t.getTime() - night.maghrib.getTime()) / span));
}

/** When an alarm at hour:minute rings during this night, or null if it falls outside it. */
export function alarmInNight(night: Night, hour: number, minute: number): Date | null {
  const f = night.fajr;
  const t = new Date(f.getFullYear(), f.getMonth(), f.getDate(), hour, minute, 0, 0);
  if (t.getTime() > f.getTime()) t.setDate(t.getDate() - 1);
  return t.getTime() >= night.maghrib.getTime() ? t : null;
}

/** "2h 12m", or "45m" under an hour. */
export function untilLabel(ms: number): string {
  const mins = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(mins / 60);
  return h > 0 ? `${h}h ${mins % 60}m` : `${mins}m`;
}
