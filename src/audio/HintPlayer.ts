/**
 * Plays cached ayah files, one at a time, and reports when each one ends.
 * Recognition must be paused while one plays (the engine does this through the
 * HINTING state; the controller also drops mic audio until 300 ms after).
 *
 * One player lives for the whole prayer. The phone has a single audio session,
 * shared with the microphone, and expo-audio shuts it down whenever a player
 * finishes, pauses or is removed, unless that player was created with
 * `keepAudioSessionActive` and still exists. Making and removing a player per
 * hint therefore killed the microphone after the first one.
 */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer, type AudioStatus } from 'expo-audio';
import { ayahAudioFile } from '../data/AudioCache';

/** Give up on a hint that hasn't started by then. */
const START_TIMEOUT_MS = 8_000;
/** Give up on a hint this long after it should have ended (no "finished" event came). */
const END_GRACE_MS = 4_000;

export async function configurePrayerAudioMode() {
  await setAudioModeAsync({
    playsInSilentMode: true,
    allowsRecording: true,
    allowsBackgroundRecording: true,
    shouldPlayInBackground: true,
    shouldRouteThroughEarpiece: false,
    interruptionMode: 'doNotMix',
  });
}

export class HintPlayer {
  private player: AudioPlayer | null = null;
  private sub: { remove(): void } | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** Ends the hint that is playing now, if any. */
  private finish: (() => void) | null = null;
  private started = false;

  constructor(
    private reciter: number,
    private volume: number,
  ) {}

  /** Plays the ayah; resolves when playback ends (or fails). Never throws. */
  play(surah: number, ayah: number): Promise<void> {
    this.finish?.();
    const file = ayahAudioFile(this.reciter, surah, ayah);
    if (!file.exists) return Promise.resolve();

    return new Promise<void>((resolve) => {
      this.started = false;
      this.finish = () => {
        this.finish = null;
        this.clearTimer();
        resolve();
      };
      try {
        const source = { uri: file.uri };
        if (this.player) {
          this.player.replace(source);
        } else {
          this.player = createAudioPlayer(source, { keepAudioSessionActive: true });
          this.player.volume = this.volume;
          this.sub = this.player.addListener('playbackStatusUpdate', (s) => this.onStatus(s));
        }
        this.giveUpAfter(START_TIMEOUT_MS);
        this.player.play();
      } catch (e) {
        console.warn('Hint playback failed', e);
        this.finish?.();
      }
    });
  }

  /** Prayer is over: stop, and give the audio session back to the phone. */
  release() {
    this.finish?.();
    this.sub?.remove();
    this.sub = null;
    try {
      this.player?.pause();
      this.player?.remove();
    } catch {
      // already released
    }
    this.player = null;
  }

  private onStatus(s: AudioStatus) {
    if (!this.finish) return;
    if (s.didJustFinish || s.error) return this.finish();
    if (s.playing && s.duration > 0 && !this.started) {
      this.started = true;
      this.giveUpAfter((s.duration - s.currentTime) * 1000 + END_GRACE_MS);
    }
  }

  private giveUpAfter(ms: number) {
    this.clearTimer();
    this.timer = setTimeout(() => {
      this.player?.pause();
      this.finish?.();
    }, ms);
  }

  private clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
