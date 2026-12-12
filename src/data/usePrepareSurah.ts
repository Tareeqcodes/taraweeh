/**
 * Makes sure everything prayer needs is on the phone before it starts:
 * the speech model (once, ~110 MB), the surah text, and the hint audio.
 *
 * Text and audio download by themselves. The model waits for a tap, because
 * it is large and the user may be on mobile data.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { downloadModelAssets, modelAssetsReady } from '../asr/modelAssets';
import { cacheSurahAudio, missingAyahs } from './AudioCache';
import { isSurahTextCached, loadSurah } from './QuranStore';
import { touchAudio } from './audioCap';

/** `surah` 0 ("any surah"): only the speech model is needed up front; audio comes once the surah is known. */
const ANY = 0;

export type PrepareState =
  | { kind: 'needsModel' }
  | { kind: 'working'; label: string; progress: number }
  | { kind: 'ready' }
  | { kind: 'error'; message: string };

/** True when prayer can start right away for this surah and reciter. */
export function isSurahReady(reciter: number, surah: number, ayahs: number) {
  if (surah === ANY) return modelAssetsReady();
  return modelAssetsReady() && isSurahTextCached(surah) && missingAyahs(reciter, surah, ayahs).length === 0;
}

export function usePrepareSurah(reciter: number, surah: number, ayahs: number) {
  const [state, setState] = useState<PrepareState>(() =>
    isSurahReady(reciter, surah, ayahs) ? { kind: 'ready' } : { kind: 'working', label: 'Checking…', progress: 0 },
  );
  const run = useRef(0);

  const prepare = useCallback(
    async (withModel: boolean) => {
      const id = ++run.current;
      const alive = () => id === run.current;
      try {
        if (!modelAssetsReady()) {
          if (!withModel) return setState({ kind: 'needsModel' });
          setState({ kind: 'working', label: 'Downloading the speech model', progress: 0 });
          await downloadModelAssets((p) => alive() && setState({ kind: 'working', label: 'Downloading the speech model', progress: p }));
        }
        if (!alive()) return;
        if (surah === ANY) return setState({ kind: 'ready' });
        if (!isSurahTextCached(surah)) {
          setState({ kind: 'working', label: 'Fetching the surah text', progress: 0 });
          await loadSurah(surah);
        }
        if (!alive()) return;
        if (missingAyahs(reciter, surah, ayahs).length > 0) {
          setState({ kind: 'working', label: 'Downloading hint audio', progress: 0 });
          await cacheSurahAudio(reciter, surah, ayahs, (p) => alive() && setState({ kind: 'working', label: 'Downloading hint audio', progress: p }));
        }
        touchAudio(reciter, surah);
        if (alive()) setState({ kind: 'ready' });
      } catch (e) {
        if (alive()) setState({ kind: 'error', message: e instanceof Error ? e.message : String(e) });
      }
    },
    [reciter, surah, ayahs],
  );

  // Start automatically (everything except the large model download).
  // Started on the next tick: the work is external (files, network), and
  // prepare() reports its first status synchronously.
  useEffect(() => {
    const timer = setTimeout(() => void prepare(false), 0); // already ready: prepare() just confirms it
    const runs = run;
    return () => {
      clearTimeout(timer);
      runs.current++; // ignore results from a run that outlived this screen or surah
    };
  }, [prepare]);

  return { state, downloadModel: () => prepare(true), retry: () => prepare(modelAssetsReady()) };
}
