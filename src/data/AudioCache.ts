/**
 * Downloads and checks per-ayah hint audio for one reciter and surah, so
 * prayer mode needs no network.
 */
import { Directory, File, Paths } from 'expo-file-system';
import { fetchRecitationByChapter, isProxyConfigured, resolveAudioUrl } from './qfClient';
import { reciterById } from './reciters';
import { pad3 } from './surahs';

function surahDir(reciter: number, surah: number): Directory {
  const d = new Directory(Paths.document, 'audio', String(reciter), String(surah));
  if (!d.exists) d.create({ intermediates: true });
  return d;
}

export function ayahAudioFile(reciter: number, surah: number, ayah: number): File {
  return new File(surahDir(reciter, surah), `${pad3(surah)}${pad3(ayah)}.mp3`);
}

const ok = (f: File) => f.exists && (f.size ?? 0) > 1000;

export function missingAyahs(reciter: number, surah: number, ayahCount: number): number[] {
  const out: number[] = [];
  for (let a = 1; a <= ayahCount; a++) if (!ok(ayahAudioFile(reciter, surah, a))) out.push(a);
  return out;
}

export function isSurahAudioCached(reciter: number, surah: number, ayahCount: number) {
  return missingAyahs(reciter, surah, ayahCount).length === 0;
}

function everyAyahUrl(reciter: number, surah: number, ayah: number) {
  return `https://everyayah.com/data/${reciterById(reciter).everyAyah}/${pad3(surah)}${pad3(ayah)}.mp3`;
}

/** Files being downloaded right now, so two callers never write the same file at once. */
const inflight = new Map<string, Promise<boolean>>();

/**
 * Download one file from the first source that works. It arrives under another
 * name and gets its own only once it is whole: on Android a lost connection
 * leaves half a file behind, and half an ayah must never be played as a hint.
 */
function downloadOnce(dest: File, urls: string[]): Promise<boolean> {
  const running = inflight.get(dest.uri);
  if (running) return running;
  const p = (async () => {
    const part = new File(dest.parentDirectory, `${dest.name}.part`);
    for (const url of urls) {
      try {
        if (part.exists) part.delete();
        await File.downloadFileAsync(url, part);
        if (!ok(part)) continue;
        if (dest.exists) dest.delete();
        await part.move(dest);
        return true;
      } catch {
        // try the next source
      }
    }
    try {
      if (part.exists) part.delete();
    } catch {
      // replaced by the next try
    }
    return false;
  })().finally(() => inflight.delete(dest.uri));
  inflight.set(dest.uri, p);
  return p;
}

/**
 * Download every missing ayah file. `onProgress` gets 0..1. With `fromAyah`,
 * that ayah and the ones after it come first (the user is about to need them),
 * then the rest of the surah.
 */
export async function cacheSurahAudio(
  reciter: number,
  surah: number,
  ayahCount: number,
  onProgress?: (fraction: number) => void,
  fromAyah = 1,
): Promise<void> {
  const missing = missingAyahs(reciter, surah, ayahCount);
  if (missing.length === 0) return onProgress?.(1);
  if (fromAyah > 1) missing.sort((a, b) => Number(a < fromAyah) - Number(b < fromAyah) || a - b);

  let qfUrls = new Map<number, string>();
  if (isProxyConfigured()) {
    try {
      const files = await fetchRecitationByChapter(reciter, surah);
      qfUrls = new Map(files.map((f) => [Number(f.verse_key.split(':')[1]), resolveAudioUrl(f.url)]));
    } catch (e) {
      console.warn('Quran Foundation audio list failed, using EveryAyah', e);
    }
  }

  let done = 0;
  const queue = [...missing];
  const worker = async () => {
    while (queue.length) {
      const a = queue.shift()!;
      const dest = ayahAudioFile(reciter, surah, a);
      if (ok(dest)) {
        done++;
        continue; // arrived meanwhile from another download
      }
      const urls = [qfUrls.get(a), everyAyahUrl(reciter, surah, a)].filter(Boolean) as string[];
      const saved = await downloadOnce(dest, urls);
      if (!saved) throw new Error(`Could not download audio for ${surah}:${a}`);
      done++;
      onProgress?.(done / missing.length);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
}

/**
 * One ayah's audio (e.g. the alarm's Al-Isra 17:79), without downloading the
 * whole surah. Resolves to the file, or null if it couldn't be fetched.
 */
export async function cacheAyahAudio(reciter: number, surah: number, ayah: number): Promise<File | null> {
  const dest = ayahAudioFile(reciter, surah, ayah);
  if (ok(dest)) return dest;
  return (await downloadOnce(dest, [everyAyahUrl(reciter, surah, ayah)])) ? dest : null;
}

/** All downloaded hint audio, every reciter and surah. */
function audioRoot() {
  return new Directory(Paths.document, 'audio');
}

/** Bytes of hint audio on the phone. */
export function audioCacheBytes(): number {
  const walk = (d: Directory): number =>
    d.list().reduce((n, x) => n + (x instanceof Directory ? walk(x) : ((x as File).size ?? 0)), 0);
  const root = audioRoot();
  return root.exists ? walk(root) : 0;
}

/** Deletes all downloaded hint audio. It downloads again the next time a surah is prepared. */
export function clearAudioCache() {
  const root = audioRoot();
  if (root.exists) root.delete();
}
