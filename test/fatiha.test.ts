/**
 * The 12 December mix-up: the opening words of Al-Fatiha ("al-hamdu lillah")
 * were taken for An-Naml 27:59, and the night was saved under An-Naml.
 */
import { describe, expect, it } from 'vitest';
import type { RecognizerResult } from '../src/asr/Recognizer';
import { ANY_SURAH, SessionEngine } from '../src/engine/SessionEngine';
import { afterBasmalah, isOnlyBasmalah, withoutBasmalah } from '../src/engine/basmalah';
import { fitsAnotherOpening, trackFatiha, type AyahText, type TrackResult } from '../src/engine/tracker';

const A = (ayah: number, text: string): AyahText => ({ surah: 1, ayah, words: text.split(' ') });
const FATIHA = [
  A(2, 'الحمد لله رب العالمين'),
  A(3, 'الرحمن الرحيم'),
  A(4, 'مالك يوم الدين'),
  A(5, 'اياك نعبد واياك نستعين'),
  A(6, 'اهدنا الصراط المستقيم'),
  A(7, 'صراط الذين انعمت عليهم غير المغضوب عليهم ولا الضالين'),
];

describe('recognising Al-Fatiha', () => {
  it('from its first words, and further on', () => {
    expect(trackFatiha('الحمد لله رب', FATIHA)).toMatchObject({ surah: 1, ayah: 2 });
    expect(trackFatiha('يوم الدين اياك نعبد واياك', FATIHA)).toMatchObject({ ayah: 5 });
  });
  it('not from the basmalah, even misheard', () => {
    for (const t of ['بسم الله الرحمن الرحيم', 'الله الرحمن الرحيم', 'ت سينم الرحمن الرحيم']) expect(trackFatiha(t, FATIHA)).toBeNull();
    expect(trackFatiha('رب العالمين الرحمن الرحيم', FATIHA)).toMatchObject({ ayah: 3 });
  });
  it('not from An-Naml 59 once it goes on past the shared words', () => {
    expect(trackFatiha('قل الحمد لله وسلام على عباده الذين اصطفى الله خير', FATIHA)).toBeNull();
  });
});

describe('the basmalah proves nothing about where they are', () => {
  it('is taken off what was heard, with words of it missed, repeated or cut by the window', () => {
    for (const b of ['بسم الله الرحمن الرحيم', 'بسم الرحمن الرحيم', 'موسوع بسم الله الرحمن الرحيم الرحيم', 'الرحمن الرحيم', 'الرحيم', 'ولا الضالين بسم الله الرحمن الرحيم'])
      expect(afterBasmalah(`${b} تبارك الذي`)).toBe('تبارك الذي');
    for (const t of ['فتبسم ضاحكا من قولها', 'الرحمن علم القران', 'الحمد لله رب العالمين الرحمن الرحيم']) expect(afterBasmalah(t)).toBe(t);
  });
  it('waits while nothing else has been said', () => {
    for (const t of ['بسم الله الرحمن الرحيم', 'بسم الرحيموع الرحمن الرحيم', 'الرحيم', 'بسم الله الرحمن الرحيم الم']) expect(isOnlyBasmalah(t)).toBe(true);
    for (const t of ['بسم الله الرحمن الرحيم تبارك الذي', 'قل هو الله احد', 'يس', 'الرحمن علم القران']) expect(isOnlyBasmalah(t)).toBe(false);
  });
  it('is not part of ayah 1, except in Al-Fatiha', () => {
    const naml = 'بسم الله الرحمن الرحيم طس تلك'.split(' ');
    expect(withoutBasmalah(27, 1, naml)).toEqual(['طس', 'تلك']);
    expect(withoutBasmalah(1, 1, naml.slice(0, 4))).toHaveLength(4);
    expect(withoutBasmalah(9, 1, 'براءه من الله ورسوله الي'.split(' '))).toHaveLength(5);
    expect(withoutBasmalah(27, 30, naml)).toHaveLength(6);
  });
});

describe('surahs that open alike', () => {
  const open = (surah: number, text: string): AyahText[] => [{ surah, ayah: 1, words: text.split(' ') }];
  const OPENINGS = [
    open(25, 'تبارك الذي نزل الفرقان علي عبده ليكون للعالمين نذيرا'),
    open(67, 'تبارك الذي بيده الملك وهو علي كل شيء قدير'),
    open(112, 'قل هو الله احد'),
  ];
  it('are not told apart by the words they share, only by what comes next', () => {
    expect(fitsAnotherOpening('تبارك الذي', 25, OPENINGS)).toBe(true);
    expect(fitsAnotherOpening('تبارك الذي بيده الملك', 67, OPENINGS)).toBe(false);
    expect(fitsAnotherOpening('قل هو الله احد', 112, OPENINGS)).toBe(false);
  });
  it('are not followed until then, and a better guess replaces a worse one', () => {
    const s = engineFor();
    const look = (t: number, surah: number, ambiguous: boolean) =>
      s.engine.onRecognition(t, { surah, ayah: 1, ayahEnd: null, score: 0.9, transcript: 'x', ambiguous }, 'x', 1500);
    look(5000, 25, true);
    look(6500, 25, true);
    expect(s.engine.surah).toBe(ANY_SURAH);
    look(8000, 67, false);
    expect(s.engine.surah).toBe(67);
  });
});

function engineFor(surah = ANY_SURAH) {
  const engine = new SessionEngine({ surah, startAyah: 1, ayahCount: surah ? 30 : 0, surahAyahCount: () => 286, ayahWords: () => ['a'], coverage: () => 1 });
  engine.start(0);
  const global = (t: number, s: number, a: number) =>
    engine.onRecognition(t, { surah: s, ayah: a, ayahEnd: null, score: 0.95, transcript: 'x' } satisfies RecognizerResult, 'x', 1500);
  const track = (t: number, s: number, a: number, wordIndex = 1) => {
    const tr: TrackResult = { surah: s, ayah: a, wordIndex, wordCount: 40, coverage: 0.4, fromSurah: s, fromAyah: a, matched: 9, quality: 0.9 };
    engine.onRecognition(t, null, 'x', 1500, 8000, tr);
  };
  return { engine, global, track };
}

describe('an unexpected place needs new words, not the same ones heard twice', () => {
  it('ignores more looks at the same words', () => {
    const s = engineFor();
    s.global(7000, 27, 59);
    s.track(8500, 27, 59, 2);
    s.track(9700, 27, 59, 2);
    expect(s.engine.surah).toBe(ANY_SURAH);
    expect(s.engine.lastSureAyah).toBeNull();
  });
  it('also when the far-off place is in the surah they chose', () => {
    const s = engineFor(27);
    s.global(7000, 27, 25);
    s.track(8500, 27, 25, 2);
    expect(s.engine.lastSureAyah).toBeNull();
    s.track(10000, 27, 26);
    expect(s.engine.lastSureAyah).toBe(26);
  });
  it('follows once they move on to the next ayah', () => {
    const s = engineFor();
    s.global(7000, 27, 59);
    s.track(9700, 27, 60);
    expect(s.engine.surah).toBe(27);
  });
  it('follows a long ayah after a few more words, without waiting for its end', () => {
    const s = engineFor();
    s.global(7000, 2, 282);
    s.track(8500, 2, 282, 4);
    expect(s.engine.surah).toBe(ANY_SURAH);
    s.track(10000, 2, 282, 8);
    expect(s.engine.surah).toBe(2);
  });
  it('follows when the search keeps finding the same place in separate audio', () => {
    const s = engineFor();
    for (const t of [7000, 8500, 10000, 11500, 13000]) s.global(t, 2, 282);
    expect(s.engine.surah).toBe(ANY_SURAH);
    s.global(15600, 2, 282);
    expect(s.engine.surah).toBe(2);
  });
});

describe('where Al-Fatiha has the first say', () => {
  it('until a surah has begun, and again only in the next rak’ah', () => {
    const s = engineFor(67);
    expect(s.engine.beforeSurah).toBe(true);
    s.global(5000, 1, 2);
    s.global(20000, 1, 7);
    expect(s.engine.beforeSurah).toBe(true);
    s.track(26000, 67, 1);
    expect(s.engine.beforeSurah).toBe(false);
    s.global(60000, 1, 2);
    expect(s.engine.rakah).toBe(2);
    expect(s.engine.beforeSurah).toBe(true);
  });
  it('choosing Al-Fatiha itself does not make Al-Baqarah the next surah', () => {
    const s = engineFor(1);
    s.track(5000, 1, 30);
    expect(s.engine.trackingRegion().every((x) => x.surah === 1)).toBe(true);
  });
});

describe('the surah a night is remembered by', () => {
  it('is the one recited most, not the first one heard', () => {
    const s = engineFor();
    s.global(7000, 27, 1);
    s.global(20000, 1, 2);
    s.global(30000, 1, 7);
    s.global(40000, 19, 1);
    s.track(44000, 19, 2);
    s.track(48000, 19, 3);
    s.engine.end(60000);
    expect(s.engine.session.surah).toBe(19);
    expect(s.engine.session.startAyah).toBe(1);
  });
});
