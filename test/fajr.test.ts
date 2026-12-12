import { describe, expect, it } from 'vitest';
import { alarmBeforeFajr, alarmInNight, clock, fajrOn, methodFor, minutesBeforeFajr, nextFajr, nightOf, nightProgress, untilLabel, type Place } from '../src/prayer/fajr';

process.env.TZ = 'Africa/Lagos';

const LAGOS: Place = { lat: 6.45, lng: 3.4, country: 'NG', source: 'location' };

describe('Fajr', () => {
  it('gives a sensible Fajr for Lagos in December (about 05:10–05:30)', () => {
    const f = fajrOn(LAGOS, new Date(2026, 11, 10, 12));
    const mins = f.getHours() * 60 + f.getMinutes();
    expect(mins).toBeGreaterThanOrEqual(5 * 60 + 5);
    expect(mins).toBeLessThanOrEqual(5 * 60 + 35);
  });

  it('picks the next Fajr: today before dawn, tomorrow after it', () => {
    const before = nextFajr(LAGOS, new Date(2026, 11, 10, 3, 0));
    expect(before.getDate()).toBe(10);
    const after = nextFajr(LAGOS, new Date(2026, 11, 10, 9, 0));
    expect(after.getDate()).toBe(11);
  });

  it('measures an alarm against the Fajr that follows it', () => {
    const f = nextFajr(LAGOS, new Date(2026, 11, 10, 22, 0));
    const ring = new Date(f.getTime() - 72 * 60000);
    expect(minutesBeforeFajr(LAGOS, ring.getHours(), ring.getMinutes(), new Date(2026, 11, 10, 22, 0))).toBe(72);
  });

  it('rounds a suggested alarm down to 5 minutes', () => {
    const { minute } = alarmBeforeFajr(LAGOS, 60, new Date(2026, 11, 10, 22, 0));
    expect(minute % 5).toBe(0);
  });

  it('uses the local method by country', () => {
    expect(methodFor('SA').method).toBe('UmmAlQura');
    expect(methodFor('PK').method).toBe('Karachi');
    expect(methodFor(null).method).toBe('MuslimWorldLeague');
  });

  it('formats 24-hour clock times', () => {
    expect(clock(new Date(2026, 0, 1, 3, 5))).toBe('03:05');
  });
});

describe('the night arc', () => {
  const lagos = { lat: 6.45, lng: 3.39, country: 'NG', source: 'location' as const }; // tests run on Lagos time
  it('runs from the Maghrib before the next Fajr to that Fajr, with the last third in between', () => {
    const now = new Date(2026, 11, 11, 2, 0); // 02:00 local
    const n = nightOf(lagos, now);
    expect(n.fajr.getTime()).toBeGreaterThan(now.getTime());
    expect(n.maghrib.getTime()).toBeLessThan(now.getTime());
    expect(n.fajr.getTime() - n.maghrib.getTime()).toBeGreaterThan(9 * 3600e3);
    expect(n.fajr.getTime() - n.maghrib.getTime()).toBeLessThan(14 * 3600e3);
    const third = (n.fajr.getTime() - n.maghrib.getTime()) / 3;
    expect(Math.abs(n.fajr.getTime() - n.lastThird.getTime() - third)).toBeLessThan(1000);
    const p = nightProgress(n, now);
    expect(p).toBeGreaterThan(0.5);
    expect(p).toBeLessThan(1);
  });
  it('in the afternoon the night has not started', () => {
    const now = new Date(2026, 11, 11, 14, 0);
    const n = nightOf(lagos, now);
    expect(nightProgress(n, now)).toBe(0);
    expect(n.maghrib.getTime()).toBeGreaterThan(now.getTime());
  });
  it('places an alarm in the night, and not one outside it', () => {
    const n = nightOf(lagos, new Date(2026, 11, 11, 2, 0));
    const a = alarmInNight(n, 3, 40)!;
    expect(a.getHours()).toBe(3);
    expect(a.getTime()).toBeLessThan(n.fajr.getTime());
    expect(alarmInNight(n, 23, 0)!.getTime()).toBeLessThan(a.getTime());
    expect(alarmInNight(n, 15, 0)).toBeNull();
  });
  it('formats the time left', () => {
    expect(untilLabel(132 * 60000)).toBe('2h 12m');
    expect(untilLabel(45 * 60000)).toBe('45m');
  });
});
