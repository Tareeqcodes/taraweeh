/**
 * Tilawa on trial: the prayer controller fed by a streaming recognizer, and
 * the spotter that hears the prayer's own phrases in Tilawa's sounds.
 *
 * The sound strings are what Tilawa's lite model really heard (Node,
 * scripts/compare-tilawa): a synthetic voice saying the phrases, and Alafasy
 * reciting 29:45 and 67:1.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PositionStream, Recognizer, StreamTake } from '../src/asr/Recognizer';

const played = vi.hoisted(() => [] as string[]);
vi.mock('expo-audio', () => ({ setAudioModeAsync: async () => {}, createAudioPlayer: () => ({}) }));
vi.mock('../src/audio/HintPlayer', () => ({
  HintPlayer: class {
    async play(surah: number, ayah: number) {
      played.push(`${surah}:${surah === 0 ? 0 : ayah}`);
    }
    release() {}
  },
}));

import { ayahHolds, PhraseSpotter, skeleton, type Sound } from '../src/asr/tilawa/phrases';
import { PrayerController } from '../src/engine/PrayerController';

/** A sound string as Tilawa's tokens, one frame each. */
const sounds = (s: string, from = 0): Sound[] => [...s].map((p, i) => ({ p, start: from + i, end: from + i }));

describe('the prayer phrases in Tilawa’s sounds', () => {
  it('hears each phrase as said', () => {
    const heard: [string, string][] = [
      ['لAه|ءaكبaرu', 'takbir'],
      ['ءaلAهu|ءaكبaر', 'takbir'],
      ['سuبحAنa|رaبi|لعaظIم', 'ruku'],
      ['سuبحAنa|رaببiيa|لءaعلA', 'sujud'],
      ['سaمiعa|لAهu|لaمi|حaمaدaه', 'tasmi'],
      ['رaببaنA|وaلaكa|لحaمد', 'tahmid'],
      ['ءaسسaلAمu|عaلaيكuم|وaرaحمaتu|لAه', 'taslim'],
    ];
    for (const [s, phrase] of heard) expect(new PhraseSpotter().push(sounds(s)).map((h) => h.phrase)).toEqual([phrase]);
  });

  it('hears nothing in plain recitation', () => {
    const mulk = 'تaبAرaكa|لaذI|بiيaدiهi|لمuلكu|وaهuوa|عaلA|كuلi|شaيءiں|قaدIر';
    const rahman = 'بiسمi|لAهi|رaحمAنi|رaحIم';
    expect(new PhraseSpotter().push(sounds(mulk + '|' + rahman))).toEqual([]);
    // "Allahu kabira" style endings are not a takbir.
    expect(new PhraseSpotter().push(sounds('ءiنa|لAهa|كAنa|عaلIيaں|كaبIرA'))).toEqual([]);
  });

  it('says where in the stream a phrase was, and finds it once', () => {
    const sp = new PhraseSpotter();
    const hits = sp.push(sounds('وaهuوa|لAه|ءaكبaرu', 100));
    expect(hits).toHaveLength(1);
    expect(hits[0].startFrame).toBeGreaterThanOrEqual(105);
    expect(sp.push(sounds('|', 200))).toEqual([]);
  });

  it('knows the ayahs that hold a phrase themselves', () => {
    // 29:45, "wa la-dhikru llahi akbar", as Tilawa heard Alafasy.
    expect(ayahHolds('وaلaذiكرu|لAهi|ءaكبaرu|وaلAهu|يaعلaمu', 'takbir')).toBe(true);
    expect(ayahHolds('تaبAرaكa|لaذI|بiيaدiهi|لمuلكu', 'takbir')).toBe(false);
    expect(skeleton('رaببaنA')).toBe('ربن');
  });
});

/** A stream that hands the controller scripted places and phrases at set times. */
function scripted(script: { at: number; take: StreamTake }[]): { rec: Recognizer; pushed: () => number } {
  let n = 0;
  let t0 = 0;
  const stream: PositionStream = {
    push: () => void n++,
    take: () => {
      const now = Date.now() - t0;
      const due = script.filter((s) => s.at <= now);
      if (!due.length) return { place: null, phrase: null };
      script.splice(0, due.length);
      const place = due.map((d) => d.take.place).filter(Boolean).at(-1) ?? null;
      const phrase = due.map((d) => d.take.phrase).filter(Boolean).at(-1) ?? null;
      return { place: place && { ...place, at: now }, phrase };
    },
    close: () => {},
  };
  const rec: Recognizer = {
    name: 'scripted',
    lastTranscript: '',
    load: async () => {},
    recognize: async () => null,
    coverage: () => 0,
    openStream: () => {
      t0 = Date.now();
      return stream;
    },
  };
  return { rec, pushed: () => n };
}

const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`);
const mulk = Array.from({ length: 30 }, (_, i) => ({ surah: 67, ayah: i + 1, text: '', textClean: '', words: words(10) }));
const place = (surah: number, ayah: number, word: number, wordCount = 10): StreamTake => ({ place: { surah, ayah, word, wordCount, at: 0 }, phrase: null });

/** Runs a prayer: `speaking(t)` says whether the mic hears a voice at t ms. Returns the hints played. */
async function pray(surah: number, script: { at: number; take: StreamTake }[], speaking: (t: number) => boolean, ms: number) {
  played.length = 0;
  const { rec, pushed } = scripted(script);
  const status: string[] = [];
  const c = new PrayerController({
    surah,
    startAyah: 1,
    ayahs: surah === 67 ? mulk : [],
    settings: { reciter: 7, hintDelayMs: 3000, endAfterSilenceMs: 180000 } as never,
    recognizer: rec,
    textFor: (s) => (s === 67 ? mulk : undefined),
    surahAyahCount: (s) => (s === 67 ? 30 : s === 1 ? 7 : 0),
    onStatus: (s) => status.push(`${s.state} ${s.surah}:${s.lastSureAyah ?? '-'} f${s.fatihaAyah}`),
  });
  c.start();
  for (let t = 0; t < ms; t += 100) {
    const pcm = new Float32Array(1600);
    const amp = speaking(t) ? 0.2 : 0.0005;
    for (let i = 0; i < pcm.length; i++) pcm[i] = amp * Math.sin(i / 3) + (Math.random() - 0.5) * 0.0002;
    c.pushChunk(pcm);
    await vi.advanceTimersByTimeAsync(100);
  }
  c.end();
  return { played: [...played], status, pushed: pushed(), session: c.engine.session };
}

describe('the prayer controller with a streaming recognizer', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] }));
  afterEach(() => vi.useRealTimers());

  // Quiet room 0-2.5 s (calibration), reciting from 2.5 s.
  const reciting = (until: number) => (t: number) => t >= 2500 && t < until;

  it('follows the places, and plays the next ayah when the reciter stops', async () => {
    const script = [3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 7500].map((at, i) => ({ at, take: place(67, 1, i + 1) }));
    const r = await pray(67, script, reciting(8000), 14000);
    expect(r.pushed).toBeGreaterThan(100); // every chunk went to the stream
    expect(r.played).toEqual(['67:2']);
    expect(r.session.events.some((e) => e.kind === 'confirmed' && e.ayah === 1)).toBe(true);
  });

  it('a takbir after the ayah is ruku, not forgetting: no hint', async () => {
    const script = [
      ...[3000, 4000, 5000, 6000, 7000].map((at, i) => ({ at, take: place(67, 1, (i + 1) * 2) })),
      { at: 8500, take: { place: null, phrase: 'takbir' as const } },
    ];
    const r = await pray(67, script, reciting(9000), 16000);
    expect(r.played).toEqual([]);
    expect(r.status.some((s) => s.startsWith('PAUSED'))).toBe(true);
  });

  it('speech it cannot place, then silence: no hint', async () => {
    const script = [3000, 4000, 5000].map((at, i) => ({ at, take: place(67, 1, (i + 1) * 3) }));
    // Places stop at 5 s, the voice carries on to 13 s (adhkar, or words it can't follow).
    const r = await pray(67, script, reciting(13000), 20000);
    expect(r.played).toEqual([]);
  });

  it('a long last word (no new place for 4 s), then silence: still the hint', async () => {
    const script = [3000, 3500, 4000, 4500, 5000].map((at, i) => ({ at, take: place(67, 1, (i + 1) * 2) }));
    const r = await pray(67, script, reciting(9000), 15000);
    expect(r.played).toEqual(['67:2']);
  });

  it('Al-Fatiha, then a surah of their choosing: the night is that surah, and Al-Fatiha gets no hint', async () => {
    const script = [
      ...[3, 4, 5, 6, 7].map((a, i) => ({ at: 3000 + i * 1000, take: place(1, a, 3, 4) })),
      ...[1, 2].flatMap((a, i) => [4, 8, 10].map((w, j) => ({ at: 9500 + i * 2000 + j * 600, take: place(67, a, w) }))),
    ];
    const r = await pray(0, script, (t) => (t >= 2500 && t < 8200) || (t >= 9300 && t < 14000), 20000);
    expect(r.status.some((s) => s.includes('f7'))).toBe(true);
    expect(r.session.surah).toBe(67);
    expect(r.played).toEqual(['67:3']);
  });

  it('one stray word after the hints (the room, heard as a word) is not the user reciting: no hint', async () => {
    const script = [
      ...[3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 7500].map((at, i) => ({ at, take: place(67, 1, i + 1) })),
      { at: 30000, take: place(67, 2, 1) },
    ];
    const r = await pray(67, script, (t) => (t >= 2500 && t < 8000) || (t >= 29800 && t < 30300), 40000);
    expect(r.played).toEqual(['67:2', '67:3', '67:4']); // the hints, then nothing more
    expect(r.session.events.filter((e) => e.kind === 'confirmed').map((e) => (e as { ayah: number }).ayah)).toEqual([1]);
  });

  it('only the basmala (Al-Fatiha 1:1) starts nothing', async () => {
    const r = await pray(0, [{ at: 3000, take: place(1, 1, 4, 4) }], reciting(4500), 10000);
    expect(r.status.some((s) => s.startsWith('FATIHA'))).toBe(false);
    expect(r.played).toEqual([]);
  });
});
