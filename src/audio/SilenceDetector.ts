/**
 * Turns per-chunk energy into speaking / silent events.
 *
 * - Noise floor is calibrated over the first `calibrationMs` of the session,
 *   then keeps following the room while it is quiet (a fan switching on, a
 *   door closing), quickly downwards and slowly upwards.
 * - Speech starts when energy stays above the start threshold for `startHoldMs`
 *   and ends when it stays below the end threshold for `endHoldMs`.
 * - The thresholds adapt to the reciter: someone reciting softly at night is
 *   only a little louder than the room, so the start threshold is half the
 *   gap between the room and their own voice (never below `minStartDb`, never
 *   above `startDb`). Until their voice is heard, `initialStartDb` is used.
 * - `markSpeech()` lets the recognizer say "words were heard just now", for
 *   speech too quiet for the energy check. Missing quiet speech is the
 *   dangerous direction (a hint over the user), so any evidence counts.
 */

export type SilenceConfig = {
  calibrationMs: number;
  /** Most the start threshold can be above the floor (loud reciters). */
  startDb: number;
  /** Least the start threshold can be above the floor (soft reciters). */
  minStartDb: number;
  /** Start threshold before the reciter's own level is known. */
  initialStartDb: number;
  endDb: number;
  startHoldMs: number;
  endHoldMs: number;
  /**
   * A burst shorter than this (a breath, a rustle, a fan) does not restart the
   * silence clock: once it ends, the silence counts from before it.
   */
  minUtteranceMs: number;
};

export const DEFAULT_SILENCE_CONFIG: SilenceConfig = {
  calibrationMs: 2000,
  startDb: 12,
  minStartDb: 6,
  initialStartDb: 6,
  endDb: 6,
  startHoldMs: 200,
  endHoldMs: 500,
  minUtteranceMs: 400,
};

export type SilenceEvent =
  | { kind: 'speaking'; t: number }
  /** silentMs counts from the moment speech ended (including the hangover). */
  | { kind: 'silent'; t: number; silentMs: number };

export function rmsDb(pcm: Float32Array): number {
  if (pcm.length === 0) return -120;
  let sum = 0;
  for (let i = 0; i < pcm.length; i++) sum += pcm[i] * pcm[i];
  const rms = Math.sqrt(sum / pcm.length);
  return rms > 0 ? 20 * Math.log10(rms) : -120;
}

export class SilenceDetector {
  private cfg: SilenceConfig;
  private calibSamples: number[] = [];
  private calibElapsed = 0;
  private floorDb: number | null = null;

  private speaking = false;
  private aboveMs = 0;
  private belowMs = 0;
  /** Time (ms) at which the last utterance ended; null while speaking. */
  private silenceStart: number | null = null;
  /** When the current utterance started, and the silence it interrupted. */
  private speechStart = 0;
  private interruptedSilenceStart: number | null = null;
  /** Running level of the reciter's voice (dBFS), once heard. */
  private voiceDb: number | null = null;

  constructor(cfg: Partial<SilenceConfig> = {}) {
    this.cfg = { ...DEFAULT_SILENCE_CONFIG, ...cfg };
  }

  get isCalibrated() {
    return this.floorDb !== null;
  }
  get noiseFloorDb() {
    return this.floorDb;
  }
  /** The reciter's typical level, once heard. */
  get voiceLevelDb() {
    return this.voiceDb;
  }

  /** dB above the floor that counts as the start of speech, for this reciter. */
  private startAbove(): number {
    if (this.floorDb === null || this.voiceDb === null) return this.cfg.initialStartDb;
    const gap = (this.voiceDb - this.floorDb) / 2;
    return Math.min(this.cfg.startDb, Math.max(this.cfg.minStartDb, gap));
  }
  /** dB above the floor below which speech has ended (always under the start threshold). */
  private endAbove(): number {
    return Math.max(3, Math.min(this.cfg.endDb, this.startAbove() - 3));
  }
  get isSpeaking() {
    return this.speaking;
  }

  /** Milliseconds of silence at time t, or 0 while speaking. */
  silentMs(t: number): number {
    return this.speaking || this.silenceStart === null ? 0 : t - this.silenceStart;
  }

  /**
   * Feed one chunk's energy (dBFS) and its duration. Returns an event when the
   * speaking state changes, and a 'silent' tick on every chunk while silent.
   */
  push(db: number, chunkMs: number, t: number): SilenceEvent | null {
    if (this.floorDb === null) {
      this.calibSamples.push(db);
      this.calibElapsed += chunkMs;
      if (this.calibElapsed >= this.cfg.calibrationMs) {
        // Median, so a cough during calibration does not raise the floor.
        const s = [...this.calibSamples].sort((a, b) => a - b);
        this.floorDb = Math.max(s[Math.floor(s.length / 2)], -90);
        this.silenceStart = t;
      }
      return null;
    }

    const floor = this.floorDb;
    if (!this.speaking) {
      // Follow the room while quiet: down fast (a fan stopped), up slowly (it never mistakes a voice for the room).
      if (db < floor + this.startAbove()) {
        const rate = db < floor ? 0.05 : 0.005;
        this.floorDb = Math.max(-90, floor + (db - floor) * rate);
      }
      if (db > floor + this.startAbove()) {
        this.aboveMs += chunkMs;
        if (this.aboveMs >= this.cfg.startHoldMs) {
          this.speaking = true;
          this.speechStart = t - this.aboveMs;
          this.interruptedSilenceStart = this.silenceStart;
          this.aboveMs = 0;
          this.belowMs = 0;
          this.silenceStart = null;
          return { kind: 'speaking', t };
        }
      } else {
        this.aboveMs = 0;
      }
      return { kind: 'silent', t, silentMs: this.silentMs(t) };
    }

    // The reciter's level, for adapting the thresholds (slow, so one loud word doesn't move it).
    if (db >= floor + this.endAbove()) this.voiceDb = this.voiceDb === null ? db : this.voiceDb + (db - this.voiceDb) * 0.03;

    if (db < floor + this.endAbove()) {
      this.belowMs += chunkMs;
      if (this.belowMs >= this.cfg.endHoldMs) {
        this.speaking = false;
        const endedAt = t - this.belowMs;
        const blip = endedAt - this.speechStart < this.cfg.minUtteranceMs;
        this.silenceStart = blip && this.interruptedSilenceStart !== null ? this.interruptedSilenceStart : endedAt;
        this.belowMs = 0;
        return { kind: 'silent', t, silentMs: this.silentMs(t) };
      }
    } else {
      this.belowMs = 0;
    }
    return null;
  }

  /**
   * Words were heard at time `t` (from the recognizer), even if they were too
   * quiet for the energy check: the silence clock can't have started before.
   */
  markSpeech(t: number) {
    if (!this.speaking && this.silenceStart !== null && t > this.silenceStart) {
      this.silenceStart = t;
      this.interruptedSilenceStart = null;
    }
  }

  /** Forget silence accumulated so far (e.g. after a hint finishes playing). */
  resetSilence(t: number) {
    if (!this.speaking) this.silenceStart = t;
  }
}
