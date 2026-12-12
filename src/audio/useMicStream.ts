/**
 * MicStream: 16 kHz mono float32 PCM from @siteed/audio-studio (formerly expo-audio-studio) in 100 ms
 * chunks, configured for recording with the screen locked.
 *
 * Start and stop are safe to call from closures made on an earlier render
 * (the prayer screen's effect does exactly that): they read the recorder and
 * their own "started" flag through refs, never from render-time state.
 *
 * While running, it also makes sure sound keeps arriving: a phone call, Siri or
 * another app can stop the microphone without any error, and prayer would then
 * go on with nobody listening. If chunks stop, the recording is restarted.
 */
import { useAudioRecorder, type AudioDataEvent, type RecordingConfig } from '@siteed/audio-studio';
import { useCallback, useEffect, useRef } from 'react';

/** No sound for this long means the microphone has stopped (chunks normally come several times a second). */
const STALLED_MS = 4_000;
const CHECK_EVERY_MS = 2_000;

export function useMicStream(onChunk: (pcm: Float32Array) => void) {
  const rec = useAudioRecorder();
  const recRef = useRef(rec);
  const cb = useRef(onChunk);
  useEffect(() => {
    recRef.current = rec;
    cb.current = onChunk;
  });

  /** True from a successful start until stop. */
  const active = useRef(false);
  const lastChunkAt = useRef(0);
  const watchdog = useRef<ReturnType<typeof setInterval> | null>(null);
  /** The start in flight, so a stop that arrives meanwhile waits for it. */
  const starting = useRef<Promise<void> | null>(null);

  const start = useCallback(({ showNotification }: { showNotification: boolean }) => {
    const config: RecordingConfig = {
      sampleRate: 16000,
      channels: 1,
      encoding: 'pcm_16bit',
      streamFormat: 'float32',
      interval: 100,
      keepAwake: true,
      showNotification,
      output: { primary: { enabled: false } },
      ios: {
        audioSession: {
          category: 'PlayAndRecord',
          mode: 'Default',
          categoryOptions: ['DefaultToSpeaker', 'AllowBluetooth'],
        },
      },
      android: { audioFocusStrategy: 'background' },
      autoResumeAfterInterruption: true,
      onAudioStream: async (e: AudioDataEvent) => {
        lastChunkAt.current = Date.now();
        if (e.data instanceof Float32Array) cb.current(e.data);
      },
    };
    const begin = async () => {
      try {
        await recRef.current.startRecording(config);
      } catch (e) {
        // A recording left running (e.g. by a session that ended badly) blocks a new one: stop it and retry once.
        if (!/already/i.test(e instanceof Error ? e.message : String(e))) throw e;
        await recRef.current.stopRecording().catch(() => {});
        await recRef.current.startRecording(config);
      }
      lastChunkAt.current = Date.now();
    };
    let restarting = false;
    const checkAlive = async () => {
      if (restarting || !active.current || Date.now() - lastChunkAt.current < STALLED_MS) return;
      restarting = true;
      try {
        await recRef.current.stopRecording().catch(() => {});
        if (active.current) await begin();
        // Prayer ended while it was starting: don't leave the microphone on.
        if (!active.current) await recRef.current.stopRecording().catch(() => {});
      } catch {
        // Still taken (a call is in progress): the next check tries again.
      } finally {
        restarting = false;
      }
    };
    const run = (async () => {
      await begin();
      active.current = true;
      if (watchdog.current) clearInterval(watchdog.current);
      watchdog.current = setInterval(() => void checkAlive(), CHECK_EVERY_MS);
    })();
    starting.current = run;
    return run.finally(() => {
      if (starting.current === run) starting.current = null;
    });
  }, []);

  const stop = useCallback(async () => {
    await starting.current?.catch(() => {});
    if (watchdog.current) clearInterval(watchdog.current);
    watchdog.current = null;
    if (!active.current) return;
    active.current = false;
    try {
      await recRef.current.stopRecording();
    } catch {
      // already stopped
    }
  }, []);

  return { start, stop, isRecording: rec.isRecording };
}
