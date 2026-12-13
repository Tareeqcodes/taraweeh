import { describe, expect, it } from 'vitest';
import { juzOf, juzSpans } from '../src/data/juz';
import { SURAHS } from '../src/data/surahs';
import { goalProgress } from '../src/journey/goal';
import { dayLabel, monthOf } from '../src/journey/month';
import { askEid, askFirstFast, ramadanNight } from '../src/journey/ramadan';
import { withSessions } from '../src/journey/recited';
import { nightOfTime } from '../src/store/encouragement';
import type { Session } from '../src/types';

const FIRST_FAST = Math.round(Date.UTC(2027, 1, 8) / 864e5); // Monday 8 February 2027
const answers = { 1448: { firstFast: FIRST_FAST } };
const at = (y: number, m: number, d: number, h: number) => nightOfTime(new Date(y, m - 1, d, h).getTime());

describe('juz', () => {
  it('cover the whole Quran once', () => {
    const all = Array.from({ length: 30 }, (_, i) => juzSpans(i + 1)).flat();
    expect(all.reduce((n, x) => n + x.to - x.from + 1, 0)).toBe(SURAHS.reduce((n, s) => n + s.ayahs, 0));
    expect(juzSpans(30)).toHaveLength(37);
    expect(juzOf(2, 141)).toBe(1);
    expect(juzOf(2, 142)).toBe(2);
    expect(juzOf(114, 6)).toBe(30);
  });
});

describe('nights of Ramadan', () => {
  it('count the night before its day: Sunday evening is night 1', () => {
    expect(ramadanNight(at(2027, 2, 7, 20), answers)?.n).toBe(1);
    expect(ramadanNight(at(2027, 2, 8, 4), answers)?.n).toBe(1); // still that night
    expect(ramadanNight(at(2027, 2, 8, 20), answers)?.n).toBe(2);
    expect(ramadanNight(at(2027, 2, 19, 4), answers)?.n).toBe(12); // the design's Friday 19 February
    expect(ramadanNight(at(2027, 2, 6, 20), answers)).toBeNull();
  });
  it('asks from the evening before, the likelier day first, until answered', () => {
    expect(askFirstFast(at(2027, 2, 6, 20), {}, 'NG')).toBeNull();
    const ng = askFirstFast(at(2027, 2, 7, 20), {}, 'NG')!;
    expect(ng.days.map(dayLabel)).toEqual(['Monday 8 February', 'Tuesday 9 February']);
    expect(askFirstFast(at(2027, 2, 7, 20), {}, 'PK')!.days.map(dayLabel)[0]).toBe('Tuesday 9 February');
    expect(askFirstFast(at(2027, 2, 7, 20), answers, 'NG')).toBeNull();
    expect(askFirstFast(at(2027, 2, 20, 20), {}, 'NG')).toBeNull();
  });
  it('never promises thirty', () => {
    const r = ramadanNight(FIRST_FAST - 1 + 29, answers);
    expect(r?.n).toBe(30);
    expect(askEid(r)).toBe(true);
    expect(ramadanNight(FIRST_FAST - 1 + 29, { 1448: { firstFast: FIRST_FAST, nights: 29 } })).toBeNull();
    expect(ramadanNight(FIRST_FAST - 1 + 30, answers)).toBeNull();
  });
});

describe('the month', () => {
  it('matches the design on night 12', () => {
    const tonight = FIRST_FAST - 1 + 11;
    const nights = [1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12].map((n) => FIRST_FAST - 2 + n);
    const m = monthOf(tonight, nights, answers);
    expect(m).toMatchObject({ title: 'Ramadan', line: 'Night 12 · 11 nights prayed', ramadan: true });
    expect(m.cells).toHaveLength(30);
    expect(m.cells[4].state).toBe('missed');
    expect(m.cells[11].state).toBe('tonight');
    expect(m.cells.filter((x) => x.ring).map((x) => x.n)).toEqual([21, 23, 25, 27, 29]);
  });
  it('is the calendar month the rest of the year, with no rings', () => {
    const m = monthOf(at(2026, 12, 13, 4), [], {}); // the night that led into Sunday 13 December
    expect(m).toMatchObject({ title: 'December', line: 'Night 13 · 0 nights prayed', ramadan: false });
    expect(m.cells).toHaveLength(31);
    expect(m.cells.some((x) => x.ring)).toBe(false);
    expect(monthOf(at(2026, 12, 31, 22), [], {}).title).toBe('January');
  });
});

const session = (night: number, surah: number, from: number, to: number): Session => ({
  id: `${night}-${surah}-${from}`,
  startedAt: night * 864e5 + 22 * 36e5,
  surah,
  startAyah: from,
  events: Array.from({ length: to - from + 1 }, (_, i) => ({ t: i, kind: 'confirmed' as const, surah, ayah: from + i, coverage: 1 })),
});

describe('goals', () => {
  it('count only what was recited since the goal was chosen', () => {
    const r = withSessions({}, [session(100, 67, 1, 30), session(200, 67, 1, 5)]);
    expect(goalProgress({ kind: 'surah', number: 67, since: 150 }, r)).toMatchObject({ label: '5 of 30 ayahs', next: { surah: 67, ayah: 6 } });
    expect(goalProgress({ kind: 'surah', number: 67, since: 50 }, r)).toMatchObject({ label: 'Complete', fraction: 1, next: null });
  });
  it('Juz ’Amma counts surahs, forgiving an ayah the app missed, and goes on with the one begun', () => {
    const r = withSessions({}, [session(10, 112, 2, 4), session(10, 78, 1, 11)]);
    const p = goalProgress({ kind: 'amma', since: 1 }, r);
    expect(p).toMatchObject({ title: 'Juz ’Amma', label: '1 of 37', next: { surah: 78, ayah: 12 }, button: 'Continue Juz ’Amma' });
  });
  it('short surahs recited the same night don’t move a longer goal, let alone finish it', () => {
    const quran = { kind: 'quran', since: 1 } as const;
    const short = [session(10, 112, 1, 4), session(10, 113, 1, 5), session(10, 114, 1, 6)];
    expect(goalProgress(quran, withSessions({}, short))).toMatchObject({ label: 'Juz 1 of 30', next: { surah: 2, ayah: 1 } });
    expect(goalProgress(quran, withSessions({}, [session(9, 2, 1, 20), ...short])).next).toEqual({ surah: 2, ayah: 21 });
    expect(goalProgress(quran, withSessions({}, [session(9, 1, 1, 7), session(9, 2, 3, 20), session(9, 67, 1, 30), ...short])).next).toEqual({ surah: 2, ayah: 21 });
  });
  it('a few ayahs of a surah further on don’t count as everything before it', () => {
    const maryam = withSessions({}, [session(10, 19, 68, 80)]); // what the app once called “Juz 16 of 30”
    expect(goalProgress({ kind: 'quran', since: 1 }, maryam)).toMatchObject({ label: 'Juz 1 of 30', next: { surah: 2, ayah: 1 } });
  });
  it('goes on from the juz they said they are on', () => {
    const goal = { kind: 'quran', number: 5, since: 1 } as const;
    expect(goalProgress(goal, {})).toMatchObject({ label: 'Juz 5 of 30', next: { surah: 4, ayah: 24 } });
    expect(goalProgress(goal, withSessions({}, [session(9, 4, 24, 60), session(9, 114, 1, 6)]))).toMatchObject({ label: 'Juz 5 of 30', next: { surah: 4, ayah: 61 } });
    const end = withSessions({}, [...Array(37)].map((_, i) => session(9, 78 + i, 1, SURAHS[77 + i].ayahs)));
    expect(goalProgress({ kind: 'quran', number: 30, since: 1 }, end)).toMatchObject({ label: 'Complete', fraction: 1, next: null });
  });
  it('reciting only the end of a surah doesn’t complete it', () => {
    const r = withSessions({}, [session(9, 67, 20, 30)]);
    expect(goalProgress({ kind: 'surah', number: 67, since: 1 }, r)).toMatchObject({ label: '11 of 30 ayahs', next: { surah: 67, ayah: 1 } });
  });
  it('a juz goes on across surahs, and the whole Quran says which juz', () => {
    const r = withSessions({}, [session(10, 1, 1, 7), session(10, 2, 1, 141)]);
    expect(goalProgress({ kind: 'juz', number: 1, since: 1 }, r).next).toBeNull();
    expect(goalProgress({ kind: 'quran', since: 1 }, r)).toMatchObject({ label: 'Juz 2 of 30', next: { surah: 2, ayah: 142 }, button: 'Continue tonight’s juz' });
    expect(goalProgress({ kind: 'juz', number: 1, since: 1 }, withSessions({}, [session(10, 1, 1, 7)])).next).toEqual({ surah: 2, ayah: 1 });
  });
});
