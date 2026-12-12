import { describe, expect, it } from 'vitest';
import {
  hintCount,
  hintedIn,
  listAyahs,
  nightLabel,
  oftenForgotten,
  recitedIn,
  sessionRange,
  weekNights,
} from '../src/store/history';
import type { Session, SessionEvent } from '../src/types';

const H = 60 * 60 * 1000;
const NOW = new Date(2026, 11, 9, 14, 0).getTime(); // Wed 9 Dec 2026, 14:00 local

function session(surah: number, startedAt: number, confirmed: number[], hints: number[] = [], startAyah?: number): Session {
  const events: SessionEvent[] = [
    ...confirmed.map((a, i) => ({ t: i, kind: 'confirmed' as const, surah, ayah: a, coverage: 1 })),
    ...hints.map((a, i) => ({ t: 100 + i, kind: 'hint' as const, surah, ayah: a })),
  ];
  return { id: String(startedAt), startedAt, endedAt: startedAt + 18 * 60 * 1000, surah, startAyah: startAyah ?? confirmed[0] ?? 1, events };
}

describe('history helpers', () => {
  it('summarises one session', () => {
    const s = session(67, NOW, [20, 21, 23, 22, 30], [22, 28, 22]);
    expect(recitedIn(s)).toEqual([20, 21, 22, 23, 30]);
    expect(hintedIn(s)).toEqual([22, 28]);
    expect(hintCount(s)).toBe(3);
    expect(sessionRange(s)).toBe('20–30');
    expect(sessionRange(session(67, NOW, [], [], 5))).toBe('5');
  });

  it('labels nights relative to now', () => {
    expect(nightLabel(new Date(2026, 11, 9, 3, 41).getTime(), NOW)).toBe('Tonight');
    expect(nightLabel(new Date(2026, 11, 8, 3, 0).getTime(), NOW)).toBe('Last night');
    expect(nightLabel(new Date(2026, 11, 6, 3, 0).getTime(), NOW)).toBe('Sunday');
    expect(nightLabel(new Date(2026, 10, 20, 3, 0).getTime(), NOW)).toBe('20 Nov');
  });

  it('counts nights in the last seven days, one per day', () => {
    const sessions = [
      session(67, NOW - 2 * H, [1]), // today, twice
      session(67, NOW - 3 * H, [2]),
      session(67, NOW - 24 * H, [1]),
      session(67, NOW - 3 * 24 * H, [1]),
      session(67, NOW - 9 * 24 * H, [1]), // older than a week
    ];
    const w = weekNights(sessions, NOW);
    expect(w.days).toHaveLength(7);
    expect(w.count).toBe(3);
    expect(w.days[6]).toMatchObject({ today: true, prayed: true });
    expect(w.days.map((d) => d.prayed)).toEqual([false, false, false, true, false, true, true]);
  });

  it('ranks the most often forgotten ayahs', () => {
    const sessions = [
      session(67, NOW, [], [22, 28]),
      session(67, NOW - 24 * H, [], [22]),
      session(36, NOW - 48 * H, [], [41, 41]),
      session(67, NOW - 72 * H, [], [22, 28]),
    ];
    expect(oftenForgotten(sessions).map((f) => [f.surah, f.ayah, f.times])).toEqual([
      [67, 22, 3],
      [67, 28, 2],
      [36, 41, 2],
    ]);
  });

  it('lists ayahs in plain English', () => {
    expect(listAyahs([22])).toBe('22');
    expect(listAyahs([22, 28])).toBe('22 and 28');
    expect(listAyahs([22, 25, 28])).toBe('22, 25 and 28');
  });
});
