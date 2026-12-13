/** Where each of the 30 juz' begins (checked against api.quran.com/api/v4/juzs). */
import { SURAHS } from './surahs';

const STARTS: [surah: number, ayah: number][] = [
  [1, 1], [2, 142], [2, 253], [3, 93], [4, 24], [4, 148], [5, 82], [6, 111], [7, 88], [8, 41],
  [9, 93], [11, 6], [12, 53], [15, 1], [17, 1], [18, 75], [21, 1], [23, 1], [25, 21], [27, 56],
  [29, 46], [33, 31], [36, 28], [39, 32], [41, 47], [46, 1], [51, 31], [58, 1], [67, 1], [78, 1],
];
export const JUZ_COUNT = STARTS.length;

export type Span = { surah: number; from: number; to: number };

/** The parts of surahs that make up a juz', in order. */
export function juzSpans(juz: number): Span[] {
  const [s0, a0] = STARTS[juz - 1];
  const next = STARTS[juz];
  const out: Span[] = [];
  for (let s = s0; s <= (next ? next[0] : 114); s++) {
    const from = s === s0 ? a0 : 1;
    const to = next && s === next[0] ? next[1] - 1 : SURAHS[s - 1].ayahs;
    if (to >= from) out.push({ surah: s, from, to });
  }
  return out;
}

export function juzOf(surah: number, ayah: number): number {
  let n = 1;
  STARTS.forEach(([s, a], i) => {
    if (surah > s || (surah === s && ayah >= a)) n = i + 1;
  });
  return n;
}
