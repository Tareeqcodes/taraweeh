import { describe, expect, it } from 'vitest';
import { lastSessionAyahs, memorisedStatus, recitedAyahs } from '../src/store/memorised';
import type { Session } from '../src/types';

function session(surah: number, ayahs: number[], id = String(Math.random())): Session {
  return {
    id,
    startedAt: 0,
    surah,
    startAyah: ayahs[0] ?? 1,
    events: ayahs.map((a, i) => ({ t: i, kind: 'confirmed' as const, surah, ayah: a, coverage: 1 })),
  };
}

describe('memorised', () => {
  it('collects recited ayahs across sessions of the same surah only', () => {
    const s = [session(67, [20, 21, 22]), session(67, [1, 2]), session(36, [1])];
    expect([...recitedAyahs(s, 67)].sort((a, b) => a - b)).toEqual([1, 2, 20, 21, 22]);
  });

  it('"last night" is only the most recent session of that surah', () => {
    const s = [session(36, [5]), session(67, [20, 21]), session(67, [1, 2, 3])];
    expect([...lastSessionAyahs(s, 67)]).toEqual([20, 21]);
  });

  it('is automatic: partial span, then full when every ayah from 1 to the end was recited', () => {
    expect(memorisedStatus(18, 110, [session(18, [1, 2, 40])], {})).toEqual({ kind: 'partial', from: 1, to: 40 });
    expect(memorisedStatus(112, 4, [session(112, [1, 2, 3, 4])], {})).toEqual({ kind: 'full' });
    expect(memorisedStatus(67, 30, [session(67, [1])], {})).toEqual({ kind: 'none' }); // too little
  });

  it('a manual mark or unmark always wins', () => {
    expect(memorisedStatus(55, 78, [], { 55: true })).toEqual({ kind: 'full' });
    expect(memorisedStatus(112, 4, [session(112, [1, 2, 3, 4])], { 112: false })).toEqual({ kind: 'none' });
  });
});
