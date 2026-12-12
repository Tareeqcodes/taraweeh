/**
 * Quran text per surah, cached on the device as JSON.
 *
 * Source: Quran Foundation via qf-proxy. If the proxy is not configured or
 * fails, falls back to the Tanzil text that ships inside the speech model's
 * assets (quran.json), which is already on the device.
 */
import { Directory, File, Paths } from 'expo-file-system';
import { normalizeArabic, words } from '../engine/normalize';
import type { Ayah } from '../types';
import { readJsonAsset, modelFile } from '../asr/modelAssets';
import { fetchVersesByChapter, isProxyConfigured } from './qfClient';

const memory = new Map<number, Ayah[]>();

function textDir(): Directory {
  const d = new Directory(Paths.document, 'quran', 'text');
  if (!d.exists) d.create({ intermediates: true });
  return d;
}
const cacheFile = (surah: number) => new File(textDir(), `${surah}.json`);

export function isSurahTextCached(surah: number): boolean {
  return memory.has(surah) || cacheFile(surah).exists;
}

export async function loadSurah(surah: number): Promise<Ayah[]> {
  const hit = memory.get(surah);
  if (hit) return hit;
  const f = cacheFile(surah);
  if (f.exists) {
    const ayahs = JSON.parse(await f.text()) as Ayah[];
    memory.set(surah, ayahs);
    return ayahs;
  }
  return fetchAndCacheSurah(surah);
}

export async function fetchAndCacheSurah(surah: number): Promise<Ayah[]> {
  let ayahs: Ayah[] | null = null;
  if (isProxyConfigured()) {
    try {
      const verses = await fetchVersesByChapter(surah);
      ayahs = verses.map((v) => {
        const simple = v.text_imlaei_simple ?? v.text_uthmani_simple ?? v.text_uthmani ?? '';
        return {
          surah,
          ayah: v.verse_number,
          text: v.text_uthmani ?? simple,
          textClean: normalizeArabic(simple),
          words: words(simple),
        };
      });
    } catch (e) {
      console.warn('Quran Foundation fetch failed, using bundled text', e);
    }
  }
  if (!ayahs || ayahs.length === 0) ayahs = await fromModelText(surah);

  const f = cacheFile(surah);
  if (f.exists) f.delete();
  f.create();
  f.write(JSON.stringify(ayahs));
  memory.set(surah, ayahs);
  return ayahs;
}

type RawVerse = { surah: number; ayah: number; text_uthmani: string; text_clean?: string };
let tanzil: RawVerse[] | null = null;

/** All verses from the model's quran.json (also used for Al-Fatiha). */
export async function tanzilVerses(): Promise<RawVerse[]> {
  if (!tanzil) {
    if (!modelFile('quran.json').exists) throw new Error('Quran text is not downloaded yet');
    tanzil = await readJsonAsset<RawVerse[]>('quran.json');
  }
  return tanzil;
}

async function fromModelText(surah: number): Promise<Ayah[]> {
  return fromVerses(await tanzilVerses(), surah);
}

function fromVerses(all: RawVerse[], surah: number): Ayah[] {
  return all
    .filter((v) => v.surah === surah)
    .map((v) => {
      const simple = v.text_clean ?? v.text_uthmani;
      return { surah, ayah: v.ayah, text: v.text_uthmani, textClean: normalizeArabic(simple), words: words(simple) };
    });
}

const fromTanzil = new Map<number, Ayah[]>();

/**
 * Any surah's text, right now: the cached copy, else the text that ships with
 * the speech model (once tanzilVerses() has loaded it). The engine needs this
 * when the user moves into a surah nobody chose.
 */
export function surahTextSync(surah: number): Ayah[] | undefined {
  const hit = memory.get(surah) ?? fromTanzil.get(surah);
  if (hit || !tanzil || surah < 1 || surah > 114) return hit;
  const ayahs = fromVerses(tanzil, surah);
  fromTanzil.set(surah, ayahs);
  return ayahs;
}
