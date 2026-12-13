/**
 * The basmalah says nothing about where someone is: it opens every surah but
 * one, and its last words are also Al-Fatiha's third ayah. The Quran text we
 * use joins it to ayah 1 of 112 surahs, so left alone, "ar-rahman ar-rahim" in
 * Al-Fatiha looks like the opening of whichever surah was chosen. Here it is
 * taken off both sides: the text we compare with, and what was heard.
 */

const LENGTH = 4; // words

/** An ayah's words (in any spelling) without the basmalah joined to its front. Al-Fatiha keeps its own. */
export function withoutBasmalah(surah: number, ayah: number, words: string[]): string[] {
  const joined = ayah === 1 && surah !== 1 && surah !== 9 && words.length > LENGTH;
  return joined ? words.slice(LENGTH) : words;
}

/** Up to and including a basmalah, even with words of it missed or repeated… */
const WHOLE = /^(?:.*\s)?بسم\s*(?:الله\s*)?(?:الرحمن\s*)?(?:الرحيم\s*)*/;
/** …or the end of one, where the window opened partway through it. */
const TAIL = /^\s*(?:الله\s*)?(?:الرحمن\s*)?(?:الرحيم\s*)+/;

/** Fewest letters besides the basmalah's own words that say anything. */
const ENOUGH_LETTERS = 8;

/** Has nothing but the basmalah (or pieces of it) been heard yet? */
export function isOnlyBasmalah(heard: string): boolean {
  const rest = afterBasmalah(heard).replace(/الرحمن|الرحيم/g, '');
  return rest !== heard && rest.replace(/\s+/g, '').length < ENOUGH_LETTERS;
}

/** What was recited after the basmalah (all of it, if there was none). */
export function afterBasmalah(heard: string): string {
  return WHOLE.test(heard) ? heard.replace(WHOLE, '') : heard.replace(TAIL, '');
}
