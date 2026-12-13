/**
 * Glue for prayer mode. Mic chunks go to the SilenceDetector and a rolling
 * 8 s buffer. While the user speaks (paced to how fast the phone keeps up,
 * every 0.8-1.5 s) and once more when they stop, the buffer goes to the
 * recognizer in three steps:
 *   1. listen:   the speech model only (a few hundred ms);
 *   2. follow:   place what was heard among the next few ayahs, word by word
 *                (engine/tracker.ts): the normal path;
 *   3. identify: the whole-Quran search, only when following can't place it
 *                (the start, after rest, Al-Fatiha, another surah, lost).
 * Words heard at the end of a window also count as speech for the silence
 * clock, so soft recitation never gets a hint played over it.
 * While a hint plays, mic audio is dropped so the app never hears itself.
 */
import type { AyahText, Heard, Recognizer, RecognizerResult } from '../asr/Recognizer';
import { HintPlayer } from '../audio/HintPlayer';
import { SilenceDetector, rmsDb } from '../audio/SilenceDetector';
import type { Ayah, Session, Settings } from '../types';
import { afterBasmalah, isOnlyBasmalah } from './basmalah';
import { FATIHA_SURAH, OPENING_AYAHS, SessionEngine, type EngineState } from './SessionEngine';
import { fitsAnotherOpening, trackFatiha, trackInRegion, type TrackResult } from './tracker';

const SAMPLE_RATE = 16000;
/** Audio the model hears each time: long enough for a few words of a slow, drawn-out reciter. */
const WINDOW_MS = 8000;
/** How often to look again while the user speaks: as fast as the phone keeps up, within these bounds. */
const RECOGNIZE_MIN_MS = 800;
const RECOGNIZE_MAX_MS = 1500;
/** Tokens in the last second of a window that count as "still speaking" (stray tokens on silence are 1-2). */
const RECENT_SPEECH_TOKENS = 3;
/** Fewest heard letters worth a whole-Quran search. */
const MIN_SEARCH_LETTERS = 8;
const HINT_TAIL_MS = 300;
/** Show the "Taking a pause?" countdown only once a pause is clearly a pause. */
const COUNTDOWN_AFTER_SILENCE_MS = 1000;

export type ControllerStatus = {
  state: EngineState;
  surah: number;
  ayah: number;
  ayahCount: number;
  rakah: number;
  /** Where recitation should pick up (paused / Fatiha screens). */
  expectedAyah: number;
  lastSureAyah: number | null;
  /** 1..7 while in Al-Fatiha, else 0. */
  fatihaAyah: number;
  /** The ayah being played, while HINTING. */
  hintingAyah: number | null;
  /** Silence is counting down to a hint (whole seconds left, ≥ 1). */
  countdown: { ayah: number; secondsLeft: number } | null;
  /** Listening but not sure where the user is. */
  unsure: boolean;
  speaking: boolean;
  lastTranscript: string;
  lastScore: number | null;
  noiseFloorDb: number | null;
  db: number;
};

export type ControllerOptions = {
  surah: number;
  startAyah: number;
  ayahs: Ayah[];
  settings: Settings;
  recognizer: Recognizer;
  /** Text of other surahs (already loaded), so recitation can move on past the chosen one. */
  textFor?: (surah: number) => Ayah[] | undefined;
  /** Ayah count of any surah. */
  surahAyahCount?: (surah: number) => number;
  /** Whether a hint's audio is on the phone. */
  canHint?: (surah: number, ayah: number) => boolean;
  onStatus?: (s: ControllerStatus) => void;
  onEnd?: (session: Session) => void;
  onWillHint?: () => void;
};

class RingBuffer {
  private buf: Float32Array;
  private len = 0;
  constructor(capacity: number) {
    this.buf = new Float32Array(capacity);
  }
  push(chunk: Float32Array) {
    const cap = this.buf.length;
    if (chunk.length >= cap) {
      this.buf.set(chunk.subarray(chunk.length - cap));
      this.len = cap;
      return;
    }
    const overflow = Math.max(0, this.len + chunk.length - cap);
    if (overflow > 0) {
      this.buf.copyWithin(0, overflow, this.len);
      this.len -= overflow;
    }
    this.buf.set(chunk, this.len);
    this.len += chunk.length;
  }
  snapshot(): Float32Array {
    return this.buf.slice(0, this.len);
  }
  clear() {
    this.len = 0;
  }
}

export class PrayerController {
  readonly engine: SessionEngine;
  private detector = new SilenceDetector();
  private ring = new RingBuffer((SAMPLE_RATE * WINDOW_MS) / 1000);
  private hint: HintPlayer;
  private opts: ControllerOptions;

  private t0 = Date.now();
  private busy = false;
  private lastRecognizeAt = 0;
  private speechSinceRecognizeMs = 0;
  private muteUntil = 0;
  /** Rolling average inference time, to pace recognition to the phone. */
  private inferMs = 600;
  private status: ControllerStatus;
  private stopped = false;
  private fatiha: AyahText[] | null = null;
  private opens: AyahText[][] | null = null;

  constructor(opts: ControllerOptions) {
    this.opts = opts;
    const byAyah = new Map(opts.ayahs.map((a) => [a.ayah, a]));
    // Full volume within the phone's own volume: the side buttons decide how loud hints are.
    this.hint = new HintPlayer(opts.settings.reciter, 1);
    this.engine = new SessionEngine(
      {
        surah: opts.surah,
        startAyah: opts.startAyah,
        ayahCount: opts.ayahs.length,
        hintDelayMs: opts.settings.hintDelayMs,
        // Older saved settings may not have this yet.
        idleEndMs: opts.settings.endAfterSilenceMs ?? 3 * 60 * 1000,
        ayahWords: (a, s) => (s === opts.surah ? byAyah.get(a)?.words : opts.textFor?.(s)?.find((x) => x.ayah === a)?.words) ?? [],
        surahAyahCount: opts.surahAyahCount,
        canHint: opts.canHint,
        coverage: (exp, tr) => opts.recognizer.coverage(exp, tr),
      },
      {
        onStateChange: () => this.emit(),
        willHint: () => opts.onWillHint?.(),
        playHint: (surah, ayah) => void this.playHint(surah, ayah),
        onEnd: (s) => {
          this.stop();
          opts.onEnd?.(s);
        },
      },
    );
    this.status = {
      state: 'IDLE',
      surah: opts.surah,
      ayah: opts.startAyah,
      ayahCount: opts.ayahs.length,
      rakah: 1,
      expectedAyah: opts.startAyah,
      lastSureAyah: null,
      fatihaAyah: 0,
      hintingAyah: null,
      countdown: null,
      unsure: false,
      speaking: false,
      lastTranscript: '',
      lastScore: null,
      noiseFloorDb: null,
      db: -120,
    };
  }

  private now() {
    return Date.now() - this.t0;
  }

  start() {
    this.t0 = Date.now();
    this.engine.start(0);
    this.emit();
  }

  /** Long press. */
  end() {
    this.engine.end(this.now());
  }

  stop() {
    this.stopped = true;
    this.hint.release();
  }

  /** Feed one mic chunk of 16 kHz mono float32 PCM. */
  pushChunk(pcm: Float32Array) {
    if (this.stopped) return;
    const t = this.now();
    if (this.engine.state === 'HINTING' || t < this.muteUntil) return;

    const chunkMs = (pcm.length / SAMPLE_RATE) * 1000;
    const db = rmsDb(pcm);
    this.ring.push(pcm);
    this.status.db = db;

    const ev = this.detector.push(db, chunkMs, t);
    this.status.noiseFloorDb = this.detector.noiseFloorDb;

    if (this.detector.isSpeaking) {
      this.speechSinceRecognizeMs += chunkMs;
      if (ev?.kind === 'speaking') {
        this.engine.onSpeaking(t);
        this.status.speaking = true;
        // "Keep going and it won't": speech cancels the countdown on screen at once.
        this.status.countdown = null;
        this.status.unsure = false;
        this.emit();
      } else {
        this.engine.onSpeaking(t);
      }
      const every = Math.min(RECOGNIZE_MAX_MS, Math.max(RECOGNIZE_MIN_MS, this.inferMs * 2.5));
      if (t - this.lastRecognizeAt >= every) void this.recognize(t);
    } else if (ev?.kind === 'silent') {
      if (this.status.speaking) {
        // Speech just ended: one last look at the tail before any hint.
        this.status.speaking = false;
        this.emit();
        void this.recognize(t).then(() => this.tickSilence());
      } else {
        this.tickSilence();
      }
    }
  }

  private tickSilence() {
    if (this.stopped || this.busy) return; // wait for the final recognition
    const t = this.now();
    const silentMs = this.detector.silentMs(t);
    this.engine.onSilence(t, silentMs);
    // Screen-only: countdown seconds and "unsure" change with time, not events.
    const cd = this.engine.state === 'LISTENING' && silentMs >= COUNTDOWN_AFTER_SILENCE_MS ? this.engine.hintCountdown(t, silentMs) : null;
    const countdown = cd && cd.msLeft > 0 ? { ayah: cd.ayah, secondsLeft: Math.ceil(cd.msLeft / 1000) } : null;
    const unsure = this.engine.isUnsure(t);
    const prev = this.status.countdown;
    if (
      unsure !== this.status.unsure ||
      (countdown === null) !== (prev === null) ||
      (countdown && prev && (countdown.secondsLeft !== prev.secondsLeft || countdown.ayah !== prev.ayah))
    ) {
      this.status.countdown = countdown;
      this.status.unsure = unsure;
      this.emit();
    }
  }

  private async recognize(t: number) {
    if (this.busy) return;
    this.busy = true;
    this.lastRecognizeAt = t;
    const speechMs = this.speechSinceRecognizeMs;
    this.speechSinceRecognizeMs = 0;
    try {
      const window = this.ring.snapshot();
      const windowMs = (window.length / SAMPLE_RATE) * 1000;
      const began = Date.now();
      const rec = this.opts.recognizer;
      const opts = { noiseFloorDb: this.detector.noiseFloorDb };

      // 1. Listen: the model only (fast). Recognizers without the split do it all in one go.
      let r: RecognizerResult | null = null;
      let heard: Heard | null | undefined;
      if (rec.listen) heard = await rec.listen(window, opts);
      else {
        r = await rec.recognize(window, opts);
        heard = rec.lastHeard;
      }
      if (this.stopped) return;
      const now = this.now();

      // Words heard at the end of the window mean the user is still reciting,
      // however softly: the silence clock can't have started before them.
      if (heard && heard.recentTokens >= RECENT_SPEECH_TOKENS && heard.tailSilenceMs !== null) {
        this.detector.markSpeech(now - heard.tailSilenceMs);
        this.engine.onSpeaking(now - heard.tailSilenceMs);
      }

      // 2. Follow: where in the next few ayahs does what we heard fit?
      //    At the start of a rak'ah Al-Fatiha has the first say: its words are
      //    inside many other ayahs, and it is the likelier one there.
      const said = heard ? afterBasmalah(heard.text) : '';
      const letters = said.replace(/\s+/g, '').length;
      let track: TrackResult | null = null;
      let fatiha: TrackResult | null = null;
      if (heard && heard.text && rec.ayahText) {
        const region = this.engine
          .trackingRegion()
          .map((x) => rec.ayahText!(x.surah, x.ayah))
          .filter((x): x is AyahText => x !== null);
        const pos = this.engine.position;
        const anchor = { surah: pos.surah, ayah: pos.ayah ?? this.engine.expectedAyah };
        const atStart = this.engine.beforeSurah;
        // Mid-surah, "bismillah" may be part of the ayah itself (Hud 41, An-Naml 30).
        if (!atStart) track = trackInRegion(heard.text, region, anchor);
        track ??= trackInRegion(said, region, anchor);
        if (atStart) {
          fatiha = trackFatiha(said, this.fatihaText());
          // The chosen surah may open with the same words (Al-Kahf): the better fit wins.
          if (fatiha && track && track.matched > fatiha.matched) fatiha = null;
          if (fatiha) track = null;
        }
        // Only a basmalah so far: it could be any surah, or Al-Fatiha. Wait for what follows.
        if (!fatiha && (atStart || !track) && this.engine.surah !== FATIHA_SURAH && isOnlyBasmalah(heard.text)) {
          this.status.lastTranscript = rec.lastTranscript;
          this.engine.onRecognition(now, null, rec.lastTranscript, 0, windowMs);
          return;
        }
      }

      // 3. Search the whole Quran only when following can't place it: the
      //    start, after rest, Al-Fatiha, another surah, or a lost position; and
      //    while the place is still a guess, to let the search change its mind.
      // (Not for scraps of a few letters: the search can't place those anyway, and it is the slow part.)
      const guessing = track !== null && this.engine.isGuess(now, track.surah, track.ayah);
      if (fatiha) {
        r = { surah: FATIHA_SURAH, ayah: fatiha.ayah, ayahEnd: null, score: fatiha.quality, transcript: rec.lastTranscript };
      } else if ((!track || guessing) && heard && rec.identify && letters >= MIN_SEARCH_LETTERS) {
        r = rec.identify({ ...heard, text: said });
        const ayah = r ? (r.ayahEnd ?? r.ayah) : 0;
        // "Ar-rahman ar-rahim" alone is the basmalah of any surah, not a new Al-Fatiha.
        if (r?.surah === FATIHA_SURAH && this.engine.surah !== FATIHA_SURAH && (ayah === 1 || (r.ayah === 3 && ayah === 3))) r = null;
        if (r && r.surah > FATIHA_SURAH && ayah <= OPENING_AYAHS) r.ambiguous = fitsAnotherOpening(said, r.surah, this.openings());
        if (guessing && (!r || r.ambiguous || !this.engine.isGuess(now, r.surah, ayah))) track = null;
      }
      this.inferMs = this.inferMs * 0.7 + (Date.now() - began) * 0.3;
      this.status.lastTranscript = rec.lastTranscript;
      this.status.lastScore = r?.score ?? null;
      this.engine.onRecognition(now, r, rec.lastTranscript, speechMs, windowMs, track);
      this.emit();
    } catch (e) {
      console.warn('recognition failed', e);
    } finally {
      this.busy = false;
    }
  }

  /** Al-Fatiha 2 to 7, as the recognizer spells it. */
  private fatihaText(): AyahText[] {
    this.fatiha ??= [2, 3, 4, 5, 6, 7].map((a) => this.opts.recognizer.ayahText?.(FATIHA_SURAH, a) ?? null).filter((x): x is AyahText => x !== null);
    return this.fatiha;
  }

  /** The first ayahs of every surah but Al-Fatiha. */
  private openings(): AyahText[][] {
    this.opens ??= Array.from({ length: 113 }, (_, i) =>
      Array.from({ length: OPENING_AYAHS }, (_, a) => this.opts.recognizer.ayahText?.(i + 2, a + 1) ?? null).filter((x): x is AyahText => x !== null),
    );
    return this.opens;
  }

  private async playHint(surah: number, ayah: number) {
    this.ring.clear();
    await this.hint.play(surah, ayah);
    if (this.stopped) return; // prayer ended while it played
    const t = this.now();
    this.muteUntil = t + HINT_TAIL_MS;
    this.ring.clear();
    this.detector.resetSilence(t + HINT_TAIL_MS);
    this.engine.hintEnded(t);
  }

  private emit() {
    const e = this.engine;
    this.status.state = e.state;
    this.status.surah = e.surah;
    this.status.ayahCount = e.ayahCount;
    this.status.ayah = e.displayAyah;
    this.status.rakah = e.rakah;
    this.status.expectedAyah = e.expectedAyah;
    this.status.lastSureAyah = e.lastSureAyah;
    this.status.fatihaAyah = e.fatihaAyah;
    this.status.hintingAyah = e.hintingAyah;
    if (e.state !== 'LISTENING') {
      this.status.countdown = null;
      this.status.unsure = false;
    }
    this.opts.onStatus?.({ ...this.status, countdown: this.status.countdown && { ...this.status.countdown } });
  }
}
