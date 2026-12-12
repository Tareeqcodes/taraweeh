/**
 * Plays one downloaded ayah at a time outside prayer (Revise tab).
 * Tapping the same ayah again stops it.
 */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ayahAudioFile } from '../data/AudioCache';

export function useAyahPlayer(reciter: number) {
  const player = useRef<AudioPlayer | null>(null);
  const sub = useRef<{ remove(): void } | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);

  const stop = useCallback(() => {
    sub.current?.remove();
    sub.current = null;
    try {
      player.current?.pause();
      player.current?.remove();
    } catch {
      // already released
    }
    player.current = null;
    setPlaying(null);
  }, []);

  useEffect(() => stop, [stop]);

  /** True when this ayah's audio is on the phone for the current reciter. */
  const isAvailable = useCallback((surah: number, ayah: number) => ayahAudioFile(reciter, surah, ayah).exists, [reciter]);

  const toggle = useCallback(
    async (surah: number, ayah: number) => {
      const key = `${surah}:${ayah}`;
      const wasPlaying = playing === key;
      stop();
      if (wasPlaying) return;
      const f = ayahAudioFile(reciter, surah, ayah);
      if (!f.exists) return;
      // Play even with the ringer switch on silent, like the hints in prayer.
      await setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
      const p = createAudioPlayer({ uri: f.uri });
      player.current = p;
      sub.current = p.addListener('playbackStatusUpdate', (s) => {
        if (s.didJustFinish) stop();
      });
      setPlaying(key);
      p.play();
    },
    [playing, reciter, stop],
  );

  return { playing, toggle, isAvailable, stop };
}
