/**
 * Makes sure everything prayer needs is on the phone before it starts: the
 * speech model with the Quran text (one download, usually finished during
 * onboarding) and the hint audio.
 *
 * The model only downloads once the user has agreed to its size; until then,
 * or while it waits for Wi-Fi, this reports what to ask.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { modelAssetsReady } from '../asr/modelAssets';
import { agreeToModelDownload, continueModelDownload, useModelDownload } from '../asr/modelDownload';
import { cacheSurahAudio, missingAyahs } from './AudioCache';
import { touchAudio } from './audioCap';

/** `surah` 0 ("any surah"): only the speech model is needed up front; audio comes once the surah is known. */
const ANY = 0;

export type PrepareState =
  | { kind: 'needsModel'; waitingForWifi: boolean }
  | { kind: 'working'; label: string; progress: number }
  | { kind: 'ready' }
  | { kind: 'error' };

/** True when prayer can start right away for this surah and reciter. */
export function isSurahReady(reciter: number, surah: number, ayahs: number) {
  return modelAssetsReady() && (surah === ANY || missingAyahs(reciter, surah, ayahs).length === 0);
}

export function usePrepareSurah(reciter: number, surah: number, ayahs: number) {
  const model = useModelDownload();
  const hasModel = model.phase === 'ready';
  const [audio, setAudio] = useState<PrepareState>(() =>
    isSurahReady(reciter, surah, ayahs) ? { kind: 'ready' } : { kind: 'working', label: 'Checking…', progress: 0 },
  );
  const run = useRef(0);

  const getAudio = useCallback(async () => {
    const id = ++run.current;
    const show = (s: PrepareState) => id === run.current && setAudio(s);
    try {
      if (surah !== ANY) {
        if (missingAyahs(reciter, surah, ayahs).length > 0) {
          const label = 'Downloading hint audio';
          show({ kind: 'working', label, progress: 0 });
          await cacheSurahAudio(reciter, surah, ayahs, (progress) => show({ kind: 'working', label, progress }));
        }
        touchAudio(reciter, surah);
      }
      show({ kind: 'ready' });
    } catch (e) {
      console.warn('hint audio download failed', e);
      show({ kind: 'error' });
    }
  }, [reciter, surah, ayahs]);

  useEffect(() => void continueModelDownload(), []);
  useEffect(() => {
    if (!hasModel) return;
    const timer = setTimeout(() => void getAudio(), 0);
    const runs = run;
    return () => {
      clearTimeout(timer);
      runs.current++; // ignore results from a run that outlived this screen or surah
    };
  }, [hasModel, getAudio]);

  let state: PrepareState = audio;
  if (!hasModel) {
    if (!model.agreed || model.phase === 'needsWifi') state = { kind: 'needsModel', waitingForWifi: model.agreed };
    else if (model.phase === 'offline' || model.phase === 'failed') state = { kind: 'error' };
    else state = { kind: 'working', label: 'Downloading the speech model', progress: model.progress };
  }
  return {
    state,
    hasModel,
    downloadModel: () => void agreeToModelDownload(),
    retry: () => void (hasModel ? getAudio() : continueModelDownload()),
  };
}
