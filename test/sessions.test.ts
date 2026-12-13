/** Saved nights must stay small: Android can't read back an item over about 2 MB, and would lose them all. */
import { describe, expect, it, vi } from 'vitest';
import { SessionEngine } from '../src/engine/SessionEngine';
import { compact, keepable } from '../src/store/sessions';
import type { Session } from '../src/types';

vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } }));

function hour(): Session {
  const e = new SessionEngine({ surah: 2, startAyah: 1, ayahCount: 286, surahAyahCount: () => 286, ayahWords: () => ['a'], coverage: () => 1 });
  e.start(0);
  for (let t = 1000; t < 3600_000; t += 1000) {
    e.onRecognition(t, null, 'x', 1000, 8000, { surah: 2, ayah: 1 + Math.floor(t / 15000), wordIndex: 1, wordCount: 9, coverage: 0.5, fromSurah: 2, fromAyah: 1, matched: 9, quality: 0.9 });
  }
  return e.session;
}

describe('saved nights', () => {
  it('an hour of recitation stays small, with every ayah in it', () => {
    const s = hour();
    expect(new Set(s.events.flatMap((e) => (e.kind === 'confirmed' ? [e.ayah] : []))).size).toBe(240);
    const size = JSON.stringify(s).length;
    expect(size).toBeLessThan(25_000);
    expect(size * 50).toBeLessThan(1_500_000);
  });
  it('nights saved the old way shrink, keeping ayahs, hints and their order', () => {
    const c = (ayah: number, t: number) => ({ t, kind: 'confirmed' as const, surah: 67, ayah, coverage: 0.5 });
    const hint = { t: 9, kind: 'hint' as const, surah: 67, ayah: 2 };
    const s = compact({ id: 'x', startedAt: 0, surah: 67, startAyah: 1, events: [c(1, 1), c(1, 2), c(1, 3), c(2, 4), hint, c(2, 10), c(2, 11)] });
    expect(s.events.map((e) => [e.kind, e.t])).toEqual([['confirmed', 1], ['confirmed', 4], ['hint', 9], ['confirmed', 10]]);
  });
  it('however long they are, the newest are kept and the total is bounded', () => {
    const big = Array.from({ length: 50 }, (_, i) => ({ ...hour(), id: String(i) }));
    const kept = keepable(big);
    expect(kept.length).toBeGreaterThan(20);
    expect(kept[0].id).toBe('0');
    expect(JSON.stringify(kept).length).toBeLessThan(710_000);
    expect(keepable([big[0]], 10)).toHaveLength(1);
  });
});
