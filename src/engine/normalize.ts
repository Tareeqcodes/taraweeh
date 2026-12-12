/**
 * Arabic normalisation used only for matching recognizer output against the
 * canonical text. Never used to alter text shown to the user.
 *
 * - removes diacritics (harakat, Quranic annotation marks) and tatweel
 * - unifies alef forms (أ إ آ ٱ) to ا
 * - ة to ه, ى to ي
 * - collapses whitespace
 */

// Harakat, tanween, shadda, sukun, superscript alef, Quranic small marks.
const DIACRITICS = /[ؐ-ًؚ-ٰٟۖ-ۭ࣓-ࣿ]/g;
const TATWEEL = /ـ/g;
const ALEF_FORMS = /[آأإٱٲٳٵ]/g; // آ أ إ ٱ ...
const NON_ARABIC = /[^ء-ي\s]/g;

export function normalizeArabic(text: string): string {
  return text
    .replace(/﻿/g, '')
    .replace(DIACRITICS, '')
    .replace(TATWEEL, '')
    .replace(ALEF_FORMS, 'ا')
    .replace(/ة/g, 'ه') // ة -> ه
    .replace(/ى/g, 'ي') // ى -> ي
    .replace(NON_ARABIC, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function words(text: string): string[] {
  const n = normalizeArabic(text);
  return n ? n.split(' ') : [];
}

/** The normalised takbir phrase. */
export const TAKBIR = normalizeArabic('الله أكبر');

/** True if the (raw or normalised) transcript contains "Allahu akbar". */
export function containsTakbir(transcript: string): boolean {
  const n = normalizeArabic(transcript);
  // Tolerate the recognizer dropping or merging the space, and "اللهاكبر".
  return n.includes(TAKBIR) || n.replace(/ /g, '').includes(TAKBIR.replace(/ /g, ''));
}

/**
 * Word coverage: share of `expected` words reached, in order, in `heard`.
 * Repeated words (from overlapping windows) do not advance it. Tolerates one
 * misheard word at a time. Used when the recognizer has no judgeAttempt.
 */
export function wordCoverage(expected: string[], heard: string[]): number {
  if (expected.length === 0) return 0;
  let i = 0;
  for (const w of heard) {
    if (i >= expected.length) break;
    if (w === expected[i]) i++;
    else if (i + 1 < expected.length && w === expected[i + 1]) i += 2;
  }
  return i / expected.length;
}
