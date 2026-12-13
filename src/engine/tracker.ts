/**
 * Word-level following: "follow, don't search".
 *
 * Once we know roughly where the user is, the next stretch of text is known.
 * Instead of asking "which of 6,236 ayahs is this?" (the global matcher: slow,
 * and it refuses short fragments), ask "where in these few ayahs does what I
 * just heard fit?". That works for a slow reciter whose window holds three
 * words and for a fast one whose window spans two ayahs, and it says exactly
 * which word they reached.
 *
 * Method: local alignment (Smith-Waterman) of the heard LETTERS against the
 * letters of the expected ayahs. Letters, not model tokens: the model spells
 * the same words with different sub-word pieces from one window to the next,
 * so token ids rarely line up, but the letters do. The alignment must explain
 * the END of what was heard (the latest words): that end is where the user is
 * now. Pure TypeScript, unit-tested.
 */

/** One ayah's words, in the same normalised spelling the model's transcript uses. */
export type AyahText = { surah: number; ayah: number; words: string[] };

export type TrackResult = {
  surah: number;
  ayah: number;
  /** 0-based index of the last word reached in that ayah. */
  wordIndex: number;
  wordCount: number;
  /** (wordIndex + 1) / wordCount. */
  coverage: number;
  /** Where the aligned stretch began (the user may have crossed an ayah boundary). */
  fromSurah: number;
  fromAyah: number;
  /** Letters that matched exactly. */
  matched: number;
  /** matched / length of the heard stretch that was aligned (0..1). */
  quality: number;
};

export type TrackOptions = {
  /** Fewest exactly matching letters to trust a placement (about two short words). */
  minMatched: number;
  /** Lowest matched / aligned-heard ratio to trust it. */
  minQuality: number;
  /** The aligned stretch must end within this many letters of the end of what was heard. */
  tailSlack: number;
  /**
   * Least share of ALL heard letters that must be explained. Arabic shares many
   * letters ("ال", "الله", "هو"), so a short lucky stretch is not enough; the
   * window is normally all recitation from the region.
   */
  minExplained: number;
  /** Fewest ayah words matched completely, letter for letter, inside the aligned stretch. */
  minWholeWords: number;
};

export const TRACK_DEFAULTS: TrackOptions = { minMatched: 6, minQuality: 0.65, tailSlack: 3, minExplained: 0.5, minWholeWords: 2 };

/** More letters than the basmalah shares with Al-Fatiha 2 and 3 ("لله", "الرحمن الرحيم"). */
const PAST_BASMALAH = 18;

/**
 * Is this Al-Fatiha? `fatiha` is its ayahs 2 to 7. A match that ends at
 * "ar-rahman ar-rahim" needs more than those words: a misheard basmalah has them too.
 */
export function trackFatiha(heard: string, fatiha: AyahText[]): TrackResult | null {
  const r = trackInRegion(heard, fatiha);
  return r && (r.ayah !== 3 || r.matched > PAST_BASMALAH) ? r : null;
}

/**
 * Do these words fit another surah's opening about as well as the one found?
 * Many surahs open alike ("tabaraka alladhi", "al-hamdu lillah", "sabbaha
 * lillah"). `openings` is the first ayahs of every surah.
 */
export function fitsAnotherOpening(heard: string, surah: number, openings: AyahText[][]): boolean {
  const own = trackInRegion(heard, openings.find((o) => o[0]?.surah === surah) ?? []);
  if (!own) return true; // it doesn't even fit the one found
  return openings.some((o) => o[0]?.surah !== surah && (trackInRegion(heard, o)?.matched ?? 0) >= own.matched - 2);
}

const MATCH = 2;
const MISMATCH = -1;
const GAP = -1;

/** Letters only: spaces and anything else that isn't part of the spelling are dropped. */
function letters(s: string): string[] {
  return Array.from(s.replace(/\s+/g, ''));
}

/**
 * Find where `heard` (the model's transcript) fits in `region` (consecutive
 * ayahs, in order). Returns null when nothing fits well enough: the caller
 * then falls back to the global matcher, or stays where it was (and silent).
 *
 * `anchor` breaks ties between equally good fits (repeated phrases such as the
 * refrain of Ar-Rahman): the fit closest to the anchor ayah wins.
 */
export function trackInRegion(
  heard: string,
  region: AyahText[],
  anchor?: { surah: number; ayah: number },
  opts: Partial<TrackOptions> = {},
): TrackResult | null {
  const o = { ...TRACK_DEFAULTS, ...opts };
  const h = letters(heard);
  const n = h.length;
  if (n === 0 || region.length === 0) return null;

  // Flatten the region to letters; remember each letter's ayah and word.
  const ref: string[] = [];
  const refAyah: number[] = [];
  const refWord: number[] = [];
  region.forEach((a, ai) => {
    a.words.forEach((w, wi) => {
      for (const ch of letters(w)) {
        ref.push(ch);
        refAyah.push(ai);
        refWord.push(wi);
      }
    });
  });
  const m = ref.length;
  if (m === 0) return null;

  // Smith-Waterman, keeping the whole matrix (a few hundred letters each way at most).
  const W = m + 1;
  const H = new Int32Array((n + 1) * W);
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const diag = H[(i - 1) * W + (j - 1)] + (h[i - 1] === ref[j - 1] ? MATCH : MISMATCH);
      const up = H[(i - 1) * W + j] + GAP;
      const left = H[i * W + (j - 1)] + GAP;
      H[i * W + j] = Math.max(0, diag, up, left);
    }
  }

  // Best alignment that explains the end of what was heard: only cells where a
  // heard letter truly matches, so the latest words must fit (not an older phrase).
  type Cand = { i: number; j: number; score: number };
  const cands: Cand[] = [];
  for (let i = Math.max(1, n - o.tailSlack); i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const sc = H[i * W + j];
      if (sc > 0 && h[i - 1] === ref[j - 1]) cands.push({ i, j, score: sc });
    }
  }
  if (cands.length === 0) return null;
  const top = Math.max(...cands.map((c) => c.score));
  const pool = cands.filter((c) => c.score >= top * 0.95);

  // Ties: the fit closest to the anchor ayah, then the later heard end.
  const anchorIdx = anchor ? region.findIndex((a) => a.surah === anchor.surah && a.ayah === anchor.ayah) : -1;
  pool.sort((a, b) => {
    const da = anchorIdx < 0 ? 0 : Math.abs(refAyah[a.j - 1] - anchorIdx);
    const db = anchorIdx < 0 ? 0 : Math.abs(refAyah[b.j - 1] - anchorIdx);
    return b.score - a.score || da - db || b.i - a.i;
  });
  const best = pool[0];

  // Trace back to count matches and find where the alignment started.
  let i = best.i;
  let j = best.j;
  let matched = 0;
  let startI = i;
  let startJ = j;
  const refMatched = new Uint8Array(m);
  while (i > 0 && j > 0 && H[i * W + j] > 0) {
    const here = H[i * W + j];
    const isMatch = h[i - 1] === ref[j - 1];
    if (here === H[(i - 1) * W + (j - 1)] + (isMatch ? MATCH : MISMATCH)) {
      if (isMatch) {
        matched++;
        refMatched[j - 1] = 1;
      }
      startI = i;
      startJ = j;
      i--;
      j--;
    } else if (here === H[(i - 1) * W + j] + GAP) {
      startI = i;
      i--;
    } else {
      startJ = j;
      j--;
    }
  }
  const alignedHeard = best.i - startI + 1;
  const quality = alignedHeard > 0 ? matched / alignedHeard : 0;
  if (matched < o.minMatched || quality < o.minQuality || matched / n < o.minExplained) return null;

  // Whole words: every letter of an ayah word inside the stretch matched.
  let wholeWords = 0;
  let k = startJ - 1;
  while (k < best.j) {
    const ai = refAyah[k];
    const wi = refWord[k];
    let e = k;
    let all = true;
    while (e < m && refAyah[e] === ai && refWord[e] === wi) {
      if (!refMatched[e]) all = false;
      e++;
    }
    const wordStartsInside = k === 0 || refAyah[k - 1] !== ai || refWord[k - 1] !== wi;
    if (all && wordStartsInside && e <= best.j) wholeWords++;
    k = e;
  }
  if (wholeWords < o.minWholeWords) return null;

  const endAyah = region[refAyah[best.j - 1]];
  const wordIndex = refWord[best.j - 1];
  const wordCount = Math.max(1, endAyah.words.length);
  const fromAyah = region[refAyah[startJ - 1]];
  return {
    surah: endAyah.surah,
    ayah: endAyah.ayah,
    wordIndex,
    wordCount,
    coverage: Math.min(1, (wordIndex + 1) / wordCount),
    fromSurah: fromAyah.surah,
    fromAyah: fromAyah.ayah,
    matched,
    quality,
  };
}
