/**
 * Prayer mode: runs the session (mic → controller → hints) and hands the live
 * status to PrayerView, which draws it. Tap the speaker twice to end.
 *
 * The chosen surah is only a head start: `surah=0` ("any surah") or a
 * different surah recited works too. Whenever the engine settles on a surah,
 * its hint audio downloads from the current ayah onwards, then the next
 * surahs; until an ayah's audio is here, no hint plays for it.
 */
import * as Brightness from 'expo-brightness';
import { File, Paths } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { getRecognizer } from '../src/asr';
import { configurePrayerAudioMode } from '../src/audio/HintPlayer';
import { allowListening } from '../src/audio/permissions';
import { useMicStream } from '../src/audio/useMicStream';
import { ayahAudioFile, cacheSurahAudio } from '../src/data/AudioCache';
import { enforceAudioCap, touchAudio } from '../src/data/audioCap';
import { loadSurah, surahTextSync, tanzilVerses } from '../src/data/QuranStore';
import { ayahCountOf, nextSurahs, prefetchNextSurahs } from '../src/data/prefetch';
import type { Ayah } from '../src/types';
import { PrayerController, type ControllerStatus } from '../src/engine/PrayerController';
import { useSessions } from '../src/store/sessions';
import { useSettings } from '../src/store/settings';
import { PrayerView } from '../src/ui/PrayerView';
import { useRevision } from '../src/store/revision';
import { usePresence } from '../src/together/usePresence';

export default function Prayer() {
  // Dimmed keep-awake fallback, in case the OS stops the mic when locked.
  useKeepAwake();
  const params = useLocalSearchParams<{ surah: string; ayah: string; testFile?: string }>();
  const surah = Number(params.surah);
  const startAyah = Number(params.ayah) || 1;
  const settings = useSettings();
  const addSession = useSessions((x) => x.add);

  const ctrl = useRef<PrayerController | null>(null);
  const [status, setStatus] = useState<ControllerStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mic = useMicStream((pcm) => ctrl.current?.pushChunk(pcm));
  // The surah actually being recited (0 until the app knows, with "any surah").
  const reciting = status?.surah ?? surah;
  usePresence(reciting);
  const usedSurahs = useRef(new Set<number>());

  // A surah the engine settled on: its audio from where the user is, then the next surahs.
  const atAyah = useRef(startAyah);
  const known = reciting > 0 ? reciting : null;
  useEffect(() => {
    if (known === null) return;
    usedSurahs.current.add(known);
    touchAudio(settings.reciter, known);
    let cancelled = false;
    void cacheSurahAudio(settings.reciter, known, ayahCountOf(known), undefined, atAyah.current)
      .catch(() => {}) // offline: no hints for ayahs not already here
      .then(() => {
        if (!cancelled) void prefetchNextSurahs(settings.reciter, known, () => cancelled);
      });
    return () => {
      cancelled = true;
    };
  }, [known, settings.reciter]);

  useEffect(() => {
    let cancelled = false;
    let prevBrightness: number | null = null;
    let stopFeed: (() => void) | null = null;
    // Developer test mode writes what the engine did next to the recording.
    const testLog = __DEV__ && params.testFile ? testLogger(params.testFile) : null;

    (async () => {
      try {
        // Before the screen dims, so any question from the phone can be read.
        const listening = await allowListening();
        if (cancelled) return;
        // The screen always goes almost dark during prayer: nobody wants a glowing phone beside the mat.
        try {
          prevBrightness = await Brightness.getBrightnessAsync();
          await Brightness.setBrightnessAsync(0.02);
        } catch {
          // brightness is best-effort
        }
        await configurePrayerAudioMode();
        const ayahs = surah > 0 ? await loadSurah(surah) : [];
        const recognizer = getRecognizer();
        await recognizer.load();
        // Every surah's text ships with the speech model, so recitation can go
        // anywhere, offline. The chosen surah and the next ones use the cached
        // (Quran Foundation) text when there is one.
        await tanzilVerses().catch(() => {});
        const texts = new Map<number, Ayah[]>(surah > 0 ? [[surah, ayahs]] : []);
        await Promise.all((surah > 0 ? nextSurahs(surah) : []).map((s) => loadSurah(s).then((a) => texts.set(s, a), () => {})));
        if (cancelled) return;

        const c = new PrayerController({
          surah,
          startAyah,
          ayahs,
          settings,
          recognizer,
          textFor: (s) => texts.get(s) ?? surahTextSync(s),
          surahAyahCount: ayahCountOf,
          canHint: (s, a) => ayahAudioFile(settings.reciter, s, a).exists,
          onStatus: (s) => {
            atAyah.current = s.ayah;
            setStatus(s);
            testLog?.(s);
          },
          onWillHint: () => {
            if (settings.hapticTick) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          },
          onEnd: (session) => {
            void mic.stop();
            enforceAudioCap([...usedSurahs.current].map((s) => ({ reciter: settings.reciter, surah: s })));
            // Nothing recited and nothing played: nothing worth a summary or history entry.
            const anything = session.events.some((e) => e.kind === 'confirmed' || e.kind === 'hint');
            if (!anything) return router.replace('/');
            addSession(session);
            // Where a hint was needed goes straight onto the revise list.
            for (const e of session.events) if (e.kind === 'hint') useRevision.getState().add(e.surah, e.ayah);
            router.replace({ pathname: '/summary', params: { id: session.id } });
          },
        });
        ctrl.current = c;
        c.start();
        // Developer test mode: feed a recording instead of the microphone, in real time.
        if (__DEV__ && params.testFile) {
          stopFeed = feedTestFile(params.testFile, (pcm) => c.pushChunk(pcm));
          return;
        }
        await mic.start(listening);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    })();

    return () => {
      cancelled = true;
      stopFeed?.();
      ctrl.current?.stop();
      void mic.stop();
      // Android's own brightness is untouched underneath: just stop overriding it.
      if (prevBrightness !== null && Platform.OS === 'ios') void Brightness.setBrightnessAsync(prevBrightness).catch(() => {});
      else void Brightness.restoreSystemBrightnessAsync?.().catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const end = () => {
    if (ctrl.current) ctrl.current.end();
    else router.back();
  };

  return (
    <PrayerView
      status={status}
      error={error}
      surah={surah}
      onEnd={end}
    />
  );
}

/**
 * Developer test mode: Documents/test/<name>.log gets a line each time the
 * engine's state, surah, ayah or hint changes (seconds since start).
 */
function testLogger(name: string): (s: ControllerStatus) => void {
  const f = new File(Paths.document, 'test', `${name.replace(/[^\w-]/g, '')}.log`);
  const t0 = Date.now();
  const lines: string[] = [];
  let last = '';
  return (s) => {
    const now = `${s.state} ${s.surah}:${s.ayah}${s.hintingAyah ? ` hint ${s.surah}:${s.hintingAyah}` : ''}`;
    if (now === last) return;
    last = now;
    lines.push(`${((Date.now() - t0) / 1000).toFixed(1)}s ${now}`);
    try {
      if (!f.exists) f.create();
      f.write(lines.join('\n'));
    } catch {
      // best effort
    }
  };
}

/**
 * Developer test mode: stream Documents/test/<name>.f32 (16 kHz mono float32,
 * little-endian) into the engine in 100 ms chunks at real-time pace, as if it
 * came from the microphone. Returns a function that stops it.
 */
function feedTestFile(name: string, push: (pcm: Float32Array) => void): () => void {
  const f = new File(Paths.document, 'test', `${name.replace(/[^\w-]/g, '')}.f32`);
  if (!f.exists) throw new Error(`Test file not found: test/${name}.f32`);
  const bytes = f.bytesSync();
  const pcm = new Float32Array(bytes.byteLength >> 2);
  new Uint8Array(pcm.buffer).set(bytes.subarray(0, pcm.length * 4));
  const CHUNK = 1600;
  let at = 0;
  const id = setInterval(() => {
    if (at >= pcm.length) return clearInterval(id);
    push(pcm.slice(at, at + CHUNK));
    at += CHUNK;
  }, 100);
  return () => clearInterval(id);
}
