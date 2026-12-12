/**
 * Step one of free recitation: the chosen surah (and ayah) is a head start,
 * never a lock, and "Any surah" finds it from the recitation. A place nobody
 * expected is only followed once a later window agrees; mid-surah lookalikes
 * are still ignored.
 */
import { describe, expect, it } from 'vitest';
import type { RecognizerResult } from '../src/asr/Recognizer';
import { ANY_SURAH, SessionEngine } from '../src/engine/SessionEngine';
import type { TrackResult } from '../src/engine/tracker';

const COUNTS: Record<number, number> = { 1: 7, 36: 83, 67: 30, 112: 4, 113: 5, 114: 6 };

function setup(surah: number, startAyah = 1) {
  const hints: { surah: number; ayah: number }[] = [];
  const engine = new SessionEngine(
    {
      surah,
      startAyah,
      ayahCount: COUNTS[surah] ?? 0,
      surahAyahCount: (s) => COUNTS[s] ?? 0,
      ayahWords: () => ['a', 'b', 'c', 'd'],
      coverage: () => 1,
    },
    { playHint: (s, a) => hints.push({ surah: s, ayah: a }) },
  );
  let t = 0;
  engine.start(t);
  engine.onRecognition((t += 100), null, 'الله اكبر', 500);
  return {
    engine,
    hints,
    match(s: number, a: number) {
      engine.onSpeaking(t);
      t += 2000;
      const r: RecognizerResult = { surah: s, ayah: a, ayahEnd: null, score: 0.95, transcript: 'x' };
      engine.onRecognition(t, r, 'x', 2000);
    },
    track(s: number, a: number) {
      engine.onSpeaking(t);
      t += 1500;
      const tr: TrackResult = { surah: s, ayah: a, wordIndex: 3, wordCount: 4, coverage: 1, fromSurah: s, fromAyah: a, matched: 10, quality: 0.9 };
      engine.onRecognition(t, null, 'x', 1500, 8000, tr);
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
}

describe('any surah', () => {
  it('has nothing to follow until the recitation says where', () => {
    const s = setup(ANY_SURAH);
    expect(s.engine.trackingRegion()).toEqual([]);
    s.silence(6000);
    expect(s.hints).toEqual([]);
  });

  it('finds a surah from its opening, follows it and hints', () => {
    const s = setup(ANY_SURAH);
    s.match(113, 1);
    expect(s.engine.surah).toBe(113);
    s.track(113, 2);
    s.silence(4000);
    expect(s.hints).toEqual([{ surah: 113, ayah: 3 }]);
    expect(s.engine.session.surah).toBe(113);
    expect(s.engine.session.startAyah).toBe(1);
  });

  it('starting mid-surah waits for a second window, then follows', () => {
    const s = setup(ANY_SURAH);
    s.match(36, 40);
    expect(s.engine.surah).toBe(ANY_SURAH); // not yet
    s.silence(4000);
    expect(s.hints).toEqual([]); // nothing plays on one window
    expect(s.engine.trackingRegion()).toContainEqual({ surah: 36, ayah: 41 });
    s.track(36, 41);
    expect(s.engine.surah).toBe(36);
    s.silence(4000);
    expect(s.hints).toEqual([{ surah: 36, ayah: 42 }]);
    expect(s.engine.session.surah).toBe(36);
    expect(s.engine.session.startAyah).toBe(41);
  });

  it('a second window somewhere else replaces the guess instead of confirming it', () => {
    const s = setup(ANY_SURAH);
    s.match(36, 40);
    s.match(67, 20);
    expect(s.engine.surah).toBe(ANY_SURAH);
    s.match(67, 21);
    expect(s.engine.surah).toBe(67);
  });
});

describe('the chosen surah is a head start, not a lock', () => {
  it('chosen Al-Mulk, recites Yasin from its opening: switches at once', () => {
    const s = setup(67);
    s.match(36, 1);
    expect(s.engine.surah).toBe(36);
    expect(s.engine.session.surah).toBe(36);
  });

  it('chosen Al-Mulk, recites Al-Falaq on the tracker after the search: follows it', () => {
    const s = setup(67);
    s.match(113, 2);
    s.track(113, 3);
    expect(s.engine.surah).toBe(113);
    s.silence(4000);
    expect(s.hints).toEqual([{ surah: 113, ayah: 4 }]);
  });

  it('chosen from ayah 1, starts at ayah 15: follows once a second window agrees', () => {
    const s = setup(67, 1);
    s.match(67, 15);
    expect(s.engine.lastSureAyah).toBeNull();
    s.match(67, 16);
    expect(s.engine.lastSureAyah).toBe(16);
  });

  it('mid-surah, a lookalike elsewhere is still ignored', () => {
    const s = setup(67);
    s.track(67, 1);
    s.track(67, 2);
    s.match(36, 40);
    s.match(36, 41);
    expect(s.engine.surah).toBe(67);
    expect(s.engine.lastSureAyah).toBe(2);
  });

  it('after a new Al-Fatiha, may begin anywhere again', () => {
    const s = setup(67);
    s.track(67, 1);
    s.track(67, 2);
    s.match(1, 1); // next rak'ah
    s.match(1, 7);
    s.match(36, 50);
    s.track(36, 51);
    expect(s.engine.surah).toBe(36);
    expect(s.engine.rakah).toBe(2);
  });

  it('an old guess expires', () => {
    const s = setup(ANY_SURAH);
    s.match(36, 40);
    s.silence(25000);
    s.match(36, 41);
    expect(s.engine.surah).toBe(ANY_SURAH);
  });
});
