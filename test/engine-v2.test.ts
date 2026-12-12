/**
 * The step 2 engine: word-level placements from the tracker, moving on into
 * the next surah, and never hinting without the ayah's audio.
 */
import { describe, expect, it } from 'vitest';
import type { RecognizerResult } from '../src/asr/Recognizer';
import { SessionEngine } from '../src/engine/SessionEngine';
import type { TrackResult } from '../src/engine/tracker';

const COUNTS: Record<number, number> = { 1: 7, 67: 30, 112: 4, 113: 5, 114: 6 };

function setup(opts: { surah?: number; startAyah?: number; canHint?: (s: number, a: number) => boolean } = {}) {
  const hints: { surah: number; ayah: number }[] = [];
  const surah = opts.surah ?? 112;
  const engine = new SessionEngine(
    {
      surah,
      startAyah: opts.startAyah ?? 1,
      ayahCount: COUNTS[surah],
      surahAyahCount: (s) => COUNTS[s] ?? 0,
      ayahWords: () => ['a', 'b', 'c', 'd'],
      coverage: () => 1,
      canHint: opts.canHint,
    },
    { playHint: (s, a) => hints.push({ surah: s, ayah: a }) },
  );
  let t = 0;
  engine.start(t);
  engine.onRecognition((t += 100), null, 'الله اكبر', 500); // opening takbir
  const api = {
    engine,
    hints,
    /** A global (whole-Quran) match. */
    match(s: number, a: number) {
      engine.onSpeaking(t);
      t += 2000;
      const r: RecognizerResult = { surah: s, ayah: a, ayahEnd: null, score: 0.95, transcript: 'x' };
      engine.onRecognition(t, r, 'x', 2000);
    },
    /** A word-level placement from the tracker. */
    track(s: number, a: number, wordIndex: number, wordCount: number) {
      engine.onSpeaking(t);
      t += 2000;
      const tr: TrackResult = {
        surah: s,
        ayah: a,
        wordIndex,
        wordCount,
        coverage: (wordIndex + 1) / wordCount,
        fromSurah: s,
        fromAyah: a,
        matched: 10,
        quality: 0.9,
      };
      engine.onRecognition(t, null, 'x', 2000, 4000, tr);
    },
    silence(ms: number) {
      const start = t;
      while (t - start < ms) {
        t += 100;
        engine.onSilence(t, t - start);
        if (engine.state === 'HINTING') {
          t += 3000;
          engine.hintEnded(t);
          return;
        }
      }
    },
  };
  return api;
}

describe('word-level placements', () => {
  it('a slow reciter stopping mid-ayah gets that whole ayah', () => {
    const s = setup({ surah: 67 });
    s.track(67, 1, 7, 8); // finished 67:1
    s.track(67, 2, 2, 10); // three words into 67:2, then silence
    s.silence(4000);
    expect(s.hints).toEqual([{ surah: 67, ayah: 2 }]);
  });

  it('a finished ayah gets the next one', () => {
    const s = setup({ surah: 67 });
    s.track(67, 3, 11, 12);
    s.silence(4000);
    expect(s.hints).toEqual([{ surah: 67, ayah: 4 }]);
  });

  it('a tracker placement wakes listening from rest, like a global match', () => {
    const s = setup({ surah: 67 });
    s.track(67, 1, 7, 8);
    s.engine.onRecognition(99_000, null, 'الله اكبر', 1000); // takbir: rest
    expect(s.engine.state).toBe('PAUSED');
    s.track(67, 2, 3, 10);
    expect(s.engine.state).toBe('LISTENING');
  });
});

describe('moving on to the next surah', () => {
  it('follows Al-Ikhlas into Al-Falaq and hints inside Al-Falaq', () => {
    const s = setup({ surah: 112 });
    for (let a = 1; a <= 4; a++) s.match(112, a);
    s.match(113, 1);
    expect(s.engine.position).toMatchObject({ surah: 113, ayah: 1 });
    s.silence(4000);
    expect(s.hints).toEqual([{ surah: 113, ayah: 2 }]);
  });

  it('follows the tracker across the boundary too', () => {
    const s = setup({ surah: 112 });
    s.track(112, 4, 3, 4);
    s.track(113, 1, 2, 4);
    expect(s.engine.surah).toBe(113);
  });

  it('never hints from the end of one surah into the next (the silence is ruku)', () => {
    const s = setup({ surah: 112 });
    for (let a = 1; a <= 4; a++) s.match(112, a);
    s.silence(10000);
    expect(s.hints).toEqual([]);
  });

  it('ignores another surah in the middle of this one', () => {
    const s = setup({ surah: 67 });
    s.match(67, 1);
    s.match(67, 2);
    s.match(113, 1); // a lookalike opening mid-surah
    expect(s.engine.position).toMatchObject({ surah: 67, ayah: 2 });
  });

  it('only accepts the opening of a new surah, not its middle', () => {
    const s = setup({ surah: 112 });
    for (let a = 1; a <= 4; a++) s.match(112, a);
    s.match(114, 5);
    expect(s.engine.surah).toBe(112);
  });

  it('lets the user begin a different surah from the one chosen', () => {
    const s = setup({ surah: 67 });
    s.match(112, 1); // chose Al-Mulk, recited Al-Ikhlas
    expect(s.engine.position).toMatchObject({ surah: 112, ayah: 1 });
  });

  it('starts a new surah in the next rak‘ah, after Al-Fatiha', () => {
    const s = setup({ surah: 112 });
    for (let a = 1; a <= 4; a++) s.match(112, a);
    s.match(1, 1);
    s.match(1, 7);
    s.match(114, 1);
    expect(s.engine.position).toMatchObject({ surah: 114, ayah: 1 });
    expect(s.engine.rakah).toBe(2);
  });
});

describe('hint audio', () => {
  it('stays silent when the ayah to play is not downloaded', () => {
    const s = setup({ surah: 112, canHint: (surah) => surah !== 113 });
    for (let a = 1; a <= 4; a++) s.match(112, a);
    s.match(113, 1);
    s.silence(6000);
    expect(s.hints).toEqual([]);
  });
});

describe('tracking region', () => {
  it('covers one back to three ahead, and the next surah near the end', () => {
    const s = setup({ surah: 112 });
    s.match(112, 3);
    expect(s.engine.trackingRegion()).toEqual([
      { surah: 112, ayah: 2 },
      { surah: 112, ayah: 3 },
      { surah: 112, ayah: 4 },
      { surah: 113, ayah: 1 },
      { surah: 113, ayah: 2 },
    ]);
  });
});
