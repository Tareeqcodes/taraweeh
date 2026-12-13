/**
 * Quran text per surah, from the Tanzil text that comes with the speech model
 * (quran.json): one source for the whole app, always on the phone.
 */
import { Directory, Paths } from 'expo-file-system';
import { modelFile, readJsonAsset } from '../asr/modelAssets';
import { withoutBasmalah } from '../engine/basmalah';
import { normalizeArabic, words } from '../engine/normalize';
import type { Ayah } from '../types';

type RawVerse = { surah: number; ayah: number; text_uthmani: string; text_clean?: string };

let verses: RawVerse[] | null = null;
const bySurah = new Map<number, Ayah[]>();

/** Read the whole text once. Throws until the speech model has been downloaded. */
export async function loadQuranText(): Promise<void> {
  if (verses) return;
  if (!modelFile('quran.json').exists) throw new Error('Quran text is not downloaded yet');
  verses = await readJsonAsset<RawVerse[]>('quran.json');
}

/**
 * A surah's text, right now (after loadQuranText()). Synchronous, because the
 * engine needs it the moment the user moves into a surah nobody chose.
 */
export function surahText(surah: number): Ayah[] | undefined {
  const hit = bySurah.get(surah);
  if (hit || !verses || surah < 1 || surah > 114) return hit;
  const ayahs = verses
    .filter((v) => v.surah === surah)
    .map((v) => {
      const own = (t: string) => withoutBasmalah(surah, v.ayah, t.split(' ')).join(' ');
      const simple = own(v.text_clean ?? v.text_uthmani);
      return { surah, ayah: v.ayah, text: own(v.text_uthmani), textClean: normalizeArabic(simple), words: words(simple) };
    });
  bySurah.set(surah, ayahs);
  return ayahs;
}

/**
 * Earlier versions kept Quran Foundation's text on the phone for good, which
 * their terms don't allow. Remove those copies.
 */
export function removeOldQuranText() {
  try {
    const old = new Directory(Paths.document, 'quran', 'text');
    if (old.exists) old.delete();
  } catch (e) {
    console.warn('could not remove the old Quran text', e);
  }
}
