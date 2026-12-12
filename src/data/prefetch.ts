/**
 * Hint audio for the surahs that may come next. Recitation can carry on past
 * tonight's surah (the engine follows), and a hint only plays when its audio
 * is on the phone, so this downloads the next surahs quietly in the
 * background: from Home whenever the app is open online, and again during
 * prayer. No screen for it; offline it simply waits for next time.
 */
import { cacheSurahAudio, isSurahAudioCached } from './AudioCache';
import { enforceAudioCap } from './audioCap';
import { SURAHS } from './surahs';

export const ayahCountOf = (s: number) => SURAHS[s - 1]?.ayahs ?? 0;

/** The surahs after `surah` a night's recitation may carry on into: up to 3, about 60 ayahs in all. */
export function nextSurahs(surah: number): number[] {
  const out: number[] = [];
  let total = 0;
  for (let s = surah + 1; s <= 114 && out.length < 3 && total < 60; s++) {
    out.push(s);
    total += ayahCountOf(s);
  }
  return out;
}

/** Runs one after another (never two downloads fighting for the connection); the same request is never queued twice. */
let chain: Promise<void> = Promise.resolve();
const queued = new Set<string>();

/**
 * Download the next surahs' hint audio, one surah at a time, then trim the
 * audio back under the storage cap. Never throws.
 */
export function prefetchNextSurahs(reciter: number, surah: number, isCancelled: () => boolean = () => false): Promise<void> {
  if (surah < 1) return chain;
  const key = `${reciter}/${surah}`;
  if (queued.has(key)) return chain;
  queued.add(key);
  chain = chain.then(async () => {
    try {
      const next = nextSurahs(surah);
      for (const s of next) {
        if (isCancelled()) return;
        if (isSurahAudioCached(reciter, s, ayahCountOf(s))) continue;
        await cacheSurahAudio(reciter, s, ayahCountOf(s)).catch(() => {});
      }
      enforceAudioCap([surah, ...next].map((s) => ({ reciter, surah: s })));
    } finally {
      queued.delete(key);
    }
  });
  return chain;
}
