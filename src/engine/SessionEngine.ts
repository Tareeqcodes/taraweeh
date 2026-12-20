/**
 * The prayer-session state machine. Pure TypeScript with time passed in, so it
 * runs in unit tests without a phone.
 *
 * Every rule here exists to keep a wrong hint from ever playing: when in
 * doubt, stay silent.
 */
import type { RecognizerResult } from '../asr/Recognizer';
import { isSajdahAyah } from '../data/sajdah';
import type { Session, SessionEvent } from '../types';
import { TAKBIR, containsTakbir } from './normalize';
import type { TrackResult } from './tracker';

/**
 * GET_READY: started, waiting for the opening "Allahu akbar" (or any recognised
 * recitation). Silence here never prompts.
 */
export type EngineState = 'IDLE' | 'GET_READY' | 'LISTENING' | 'FATIHA' | 'HINTING' | 'PAUSED' | 'ENDED';

export const FATIHA_SURAH = 1;
/** `surah` when the user didn't choose one: the engine finds it from what it hears. */
export const ANY_SURAH = 0;

/** A recognised ayah is trusted this far behind the last sure one (people restart an ayah or two back)… */
const SEARCH_BACK = 3;
/** …and this far ahead of where we know they are. Further jumps are ignored, never followed. */
const SEARCH_AHEAD = 3;
/**
 * A place the user wasn't expected to be (another surah past its opening, or
 * far from the chosen ayah) is followed only when a later window agrees: this
 * close to it, within this long.
 */
/** Where a surah counts as just beginning. */
export const OPENING_AYAHS = 3;
const PROVISIONAL_BACK = 1;
const PROVISIONAL_AHEAD = 4;
const PROVISIONAL_MS = 20000;
/**
 * A later window only confirms a tentative place if it brings something new:
 * a later ayah, this many more words, or audio that doesn't overlap the first
 * window (a window holds 8 s). The same words heard twice prove nothing.
 */
const SEPARATE_WINDOWS_MS = 8500;
const NEW_WORDS = 3;

export type EngineConfig = {
  /** The chosen surah, or ANY_SURAH (0) to find it from the recitation. */
  surah: number;
  startAyah: number;
  /** Number of ayahs in the chosen surah. */
  ayahCount: number;
  hintDelayMs: number;
  /** Position must have been confirmed within this window to hint. */
  recencyMs: number;
  /** Ayah counts as finished at this coverage. */
  finishedCoverage: number;
  /** End the session after this long with no recitation. */
  idleEndMs: number;
  /** Speech this long that matches no Quran text, then silence, pauses. */
  unmatchedSpeechPauseMs: number;
  /**
   * A recognition window with less audio than this is too short to judge:
   * if it matches nothing, that says "not placed yet", not "not Quran". This
   * is the first second or two after a hint, when the buffer starts empty.
   */
  minJudgedWindowMs: number;
  /**
   * Hints in a row while the user stays silent: the first one, then the next
   * ayah, and so on. Stops there so a quiet takbir into ruku never turns into
   * the app reciting through ruku and sujud.
   */
  maxHintsInARow: number;
  /** Words of an ayah (normalised), for coverage. */
  ayahWords: (ayah: number, surah: number) => string[];
  /**
   * Ayah count of any surah, so recitation can carry on into the next one.
   * Without it the engine stays in the chosen surah.
   */
  surahAyahCount?: (surah: number) => number;
  /** Whether a hint for this ayah can play (its audio is on the phone). Default: yes. */
  canHint?: (surah: number, ayah: number) => boolean;
  /** Coverage of `expected` words by a transcript, 0..1. */
  coverage: (expected: string[], transcript: string) => number;
};

export const ENGINE_DEFAULTS = {
  hintDelayMs: 3000,
  recencyMs: 20000,
  finishedCoverage: 0.8,
  idleEndMs: 3 * 60 * 1000,
  unmatchedSpeechPauseMs: 1500,
  minJudgedWindowMs: 3000,
  maxHintsInARow: 3,
};

export type EngineCallbacks = {
  onStateChange?: (state: EngineState, prev: EngineState) => void;
  /** Play this ayah in full. Call `hintEnded()` when playback finishes. */
  playHint?: (surah: number, ayah: number) => void;
  /** About to play a hint (for the optional haptic tick). */
  willHint?: (surah: number, ayah: number) => void;
  onEnd?: (session: Session) => void;
};

export class SessionEngine {
  state: EngineState = 'IDLE';
  readonly session: Session;

  private cfg: EngineConfig;
  private cb: EngineCallbacks;

  /** The surah being recited now: starts as the chosen one, moves on when the user does. */
  private surahNow: number;
  /** Where recitation is expected to begin in `surahNow` before anything is confirmed. */
  private startAyahNow: number;
  private confirmedAyah: number | null = null;
  private confirmedAt = -Infinity;
  private coverage = 0;
  /** Window transcripts heard since the current ayah was first confirmed. */
  private heardForAyah = '';
  /** When set, no further hint until the user confirms this ayah (or later). */
  private hintBlockUntil: number | null = null;
  private hintedAyah: number | null = null;
  /** Hints played in the current run of silence, and the first ayah of that run. */
  private hintsInARow = 0;
  private chainStartAyah: number | null = null;
  /** The user has said anything (recognised or not) since the last hint ended. */
  private spokeSinceHint = false;
  /** Whether the most recent recognition with speech in it matched our surah. */
  private lastRecognitionMatched = true;

  private speaking = false;
  private lastSpeechAt = 0;
  private unmatchedSpeechMs = 0;

  /** Rak'ah 1 at the start; each Al-Fatiha after some surah recitation starts the next. */
  private rakahCount = 1;
  private recitedSinceFatiha = false;
  /** Last ayah of Al-Fatiha heard in the current Fatiha (0 = none yet). */
  private fatihaAyahHeard = 0;
  /**
   * Where the whole-Quran search placed the user, somewhere unexpected: not
   * followed (and no hint) until a later window agrees.
   */
  private provisional: { surah: number; ayah: number; t: number; word: number | null } | null = null;
  private placedOnce = false;

  constructor(cfg: Partial<EngineConfig> & Pick<EngineConfig, 'surah' | 'startAyah' | 'ayahCount' | 'ayahWords' | 'coverage'>, cb: EngineCallbacks = {}) {
    this.cfg = { ...ENGINE_DEFAULTS, ...cfg };
    this.cb = cb;
    this.surahNow = cfg.surah;
    this.startAyahNow = cfg.startAyah;
    this.session = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      startedAt: Date.now(),
      surah: cfg.surah,
      startAyah: cfg.startAyah,
      events: [],
    };
  }

  // ---- public read-only view -------------------------------------------

  get position() {
    return { surah: this.surahNow, ayah: this.confirmedAyah, coverage: this.coverage };
  }

  /** The surah being recited now. */
  get surah(): number {
    return this.surahNow;
  }

  /** Ayahs in the surah being recited now. */
  get ayahCount(): number {
    return this.count(this.surahNow);
  }

  private count(surah: number): number {
    if (surah === this.cfg.surah) return this.cfg.ayahCount;
    return this.cfg.surahAyahCount?.(surah) ?? 0;
  }

  private words(ayah: number, surah = this.surahNow): string[] {
    return this.cfg.ayahWords(ayah, surah);
  }

  /**
   * The ayahs the user is likely reciting next, for word-level tracking: one
   * back to three ahead of where we know they are (ahead of the last hint, if
   * hints moved them on), and the opening of the next surah once near the end.
   */
  trackingRegion(): { surah: number; ayah: number }[] {
    const out: { surah: number; ayah: number }[] = [];
    const n = this.count(this.surahNow);
    if (n > 0) {
      const anchor = this.confirmedAyah ?? this.startAyahNow;
      const ahead = Math.max(anchor, this.hintedAyah ?? 0);
      for (let a = Math.max(1, anchor - 1); a <= Math.min(n, ahead + 3); a++) out.push({ surah: this.surahNow, ayah: a });
      const next = this.surahNow + 1;
      if (ahead + 3 > n && next <= 114 && this.surahNow !== FATIHA_SURAH && this.count(next) > 0) {
        for (let a = 1; a <= Math.min(2, this.count(next)); a++) out.push({ surah: next, ayah: a });
      }
    }
    // Where the search tentatively placed them: a window that fits here confirms it.
    const p = this.provisional;
    if (p) {
      const m = this.count(p.surah);
      for (let a = Math.max(1, p.ayah - PROVISIONAL_BACK); a <= Math.min(m, p.ayah + PROVISIONAL_AHEAD); a++) {
        if (!out.some((x) => x.surah === p.surah && x.ayah === a)) out.push({ surah: p.surah, ayah: a });
      }
    }
    return out;
  }

  /**
   * No surah begun yet in this rak'ah: Al-Fatiha comes next, or is being
   * recited, or has just ended. Its "al-hamdu lillah" opens or sits inside many
   * other ayahs, so here it gets the first say (see PrayerController).
   */
  get beforeSurah(): boolean {
    return this.surahNow !== FATIHA_SURAH && !this.recitedSinceFatiha;
  }

  /** Is this place only a guess so far: where the search put the user, waiting for a later window to agree? */
  isGuess(t: number, surah: number, ayah: number): boolean {
    return this.nearProvisional(t, surah, ayah) && !(surah === this.surahNow && this.isExpected(ayah));
  }

  /** The ayah the user is expected to recite next (for the status line). */
  get displayAyah(): number {
    return this.confirmedAyah ?? this.startAyahNow;
  }

  /** Last ayah we are sure of, or null before any. */
  get lastSureAyah(): number | null {
    return this.confirmedAyah;
  }

  /** Where recitation should pick up: the current ayah if unfinished, else the next. */
  get expectedAyah(): number {
    if (this.confirmedAyah === null) return this.startAyahNow;
    if (this.coverage >= this.cfg.finishedCoverage && this.confirmedAyah < this.ayahCount) return this.confirmedAyah + 1;
    return this.confirmedAyah;
  }

  get rakah(): number {
    return this.rakahCount;
  }

  /** Last Al-Fatiha ayah heard (1..7) while in FATIHA, else 0. */
  get fatihaAyah(): number {
    return this.state === 'FATIHA' ? this.fatihaAyahHeard : 0;
  }

  /** The ayah being played right now, while HINTING. */
  get hintingAyah(): number | null {
    return this.state === 'HINTING' ? this.hintedAyah : null;
  }

  /**
   * If silence continues, which ayah will play and how long until it does.
   * Null when nothing would play (not listening, unsure, sajdah, end of surah…).
   */
  hintCountdown(t: number, silentMs: number): { ayah: number; msLeft: number } | null {
    if (!this.hintAllowed(t)) return null;
    const ayah = this.hintBlockUntil !== null ? (this.hintedAyah ?? 0) + 1 : this.nextHintAyah();
    if (!ayah) return null;
    return { ayah, msLeft: Math.max(0, this.cfg.hintDelayMs - silentMs) };
  }

  /**
   * Listening, but not sure where the user is: the position is stale, or the
   * last thing heard (now silent) matched nothing. The engine is already
   * silent in this case; this only lets the screen say so.
   */
  isUnsure(t: number): boolean {
    if (this.state !== 'LISTENING' || this.confirmedAyah === null) return false;
    // A run of hints with nothing said since: we know where they are (we played it).
    if (this.hintBlockUntil !== null && !this.spokeSinceHint) return false;
    // Finished the last ayah: that's the end of the surah, not being lost.
    if (this.confirmedAyah >= this.ayahCount && this.coverage >= this.cfg.finishedCoverage) return false;
    if (t - this.confirmedAt > this.cfg.recencyMs) return true;
    // Quiet after speech we couldn't place, and no hint is coming.
    return !this.speaking && !this.lastRecognitionMatched && !this.hintAllowed(t);
  }

  // ---- inputs -----------------------------------------------------------

  start(t: number) {
    this.session.startedAt = Date.now();
    this.lastSpeechAt = t;
    this.setState('GET_READY');
  }

  /** Long press. */
  end(t: number) {
    if (this.state === 'ENDED') return;
    this.session.endedAt = Date.now();
    this.session.rakahs = this.rakahCount;
    this.settleSurah();
    if (this.confirmedAyah !== null) {
      this.session.lastConfirmedAyah = this.confirmedAyah;
      this.session.lastSurah = this.surahNow;
    }
    this.setState('ENDED');
    void t;
    this.cb.onEnd?.(this.session);
  }

  /**
   * The night is remembered by the surah that was recited most, not simply the
   * first one heard (a single mistaken window must not name the whole night).
   */
  private settleSurah() {
    const ayahs = new Map<number, Set<number>>();
    for (const e of this.session.events) {
      if (e.kind === 'confirmed') ayahs.set(e.surah, (ayahs.get(e.surah) ?? new Set<number>()).add(e.ayah));
    }
    const most = Math.max(0, ...[...ayahs.values()].map((x) => x.size));
    if (most === 0 || ayahs.get(this.session.surah)?.size === most) return;
    for (const [surah, set] of ayahs) {
      if (set.size !== most) continue;
      this.session.surah = surah;
      this.session.startAyah = Math.min(...set);
      return;
    }
  }

  onSpeaking(t: number) {
    this.speaking = true;
    this.lastSpeechAt = t;
  }

  /** Called on every silent chunk with the silence length so far. */
  onSilence(t: number, silentMs: number) {
    if (this.state === 'ENDED') return;
    const wasSpeaking = this.speaking;
    this.speaking = false;

    // Non-Quran speech (adhkar, a missed takbir) followed by silence: pause.
    // Only when the last thing heard was unmatched: one odd window in the
    // middle of a recognised ayah must not pause the session.
    if (
      wasSpeaking &&
      this.unmatchedSpeechMs >= this.cfg.unmatchedSpeechPauseMs &&
      !this.lastRecognitionMatched
    ) {
      this.unmatchedSpeechMs = 0;
      if (this.state === 'LISTENING' || this.state === 'FATIHA') {
        this.pause(t);
        return;
      }
    }
    if (wasSpeaking) this.unmatchedSpeechMs = 0;

    if (t - this.lastSpeechAt >= this.cfg.idleEndMs) {
      this.end(t);
      return;
    }

    if (silentMs >= this.cfg.hintDelayMs && this.hintAllowed(t)) {
      this.fireHint(t);
    }
  }

  /**
   * One recognition window finished. `result` is null when the trust gate
   * rejected it; `transcript` is the raw transcript either way.
   * `windowSpeechMs` is how much new speech this window covered, and
   * `windowAudioMs` how much audio the window held in total.
   */
  onRecognition(
    t: number,
    result: RecognizerResult | null,
    transcript: string,
    windowSpeechMs: number,
    windowAudioMs = Infinity,
    track: TrackResult | null = null,
  ) {
    if (this.state === 'ENDED' || this.state === 'HINTING' || this.state === 'IDLE') return;
    if (transcript.trim()) this.spokeSinceHint = true;
    // Too little audio to say it isn't Quran: count nothing towards a pause.
    const unmatchedMs = windowAudioMs < this.cfg.minJudgedWindowMs ? 0 : windowSpeechMs;

    // The opening takbir starts the prayer. (Recognised recitation, below, does too.)
    if (this.state === 'GET_READY' && containsTakbir(transcript) && !this.ayahContainsTakbir(result)) {
      this.log({ t, kind: 'begin' });
      this.setState('LISTENING');
      return;
    }

    if (
      containsTakbir(transcript) &&
      (this.state === 'LISTENING' || this.state === 'FATIHA') &&
      !this.ayahContainsTakbir(result)
    ) {
      this.pause(t);
      return;
    }

    // Al-Fatiha is recognised by the global matcher (it is never in the tracking region).
    const isFatiha = !!result && result.surah === FATIHA_SURAH && this.surahNow !== FATIHA_SURAH;

    // Word-level placement from the tracker: the most precise signal there is.
    if (track && !isFatiha) {
      if (this.agreesWithProvisional(t, track.surah, track.ayah, track.wordIndex)) {
        // A later window fits where the search placed them: follow it now.
        if (track.surah !== this.surahNow || this.confirmedAyah === null) this.switchSurah(track.surah, track.ayah);
      } else if (track.surah !== this.surahNow) {
        // The region only reaches into the next surah near the end of this one.
        if (!this.mayStartSurah(track.surah, track.ayah)) return;
        this.switchSurah(track.surah);
      } else if (this.isGuess(t, track.surah, track.ayah)) {
        return; // the tentative place, in this same surah, with nothing new heard yet
      }
      this.provisional = null;
      this.unmatchedSpeechMs = 0;
      this.lastRecognitionMatched = true;
      if (this.state === 'PAUSED' || this.state === 'FATIHA' || this.state === 'GET_READY') {
        this.log({ t, kind: this.state === 'GET_READY' ? 'begin' : 'resume' });
        this.setState('LISTENING');
      }
      this.confirm(t, track.ayah, transcript, track.coverage);
      return;
    }

    if (!result || result.surah === 0) {
      if (transcript.trim()) {
        this.unmatchedSpeechMs += unmatchedMs;
        this.lastRecognitionMatched = false;
      }
      return;
    }

    if (result && result.surah === FATIHA_SURAH && this.surahNow !== FATIHA_SURAH) {
      this.unmatchedSpeechMs = 0;
      this.lastRecognitionMatched = true;
      if (this.state !== 'FATIHA') {
        // Al-Fatiha after some surah recitation: a new rak'ah has begun.
        if (this.recitedSinceFatiha) {
          this.rakahCount++;
          this.recitedSinceFatiha = false;
        }
        this.fatihaAyahHeard = 0;
        this.log({ t, kind: 'fatiha' });
        this.setState('FATIHA');
      }
      this.fatihaAyahHeard = Math.max(this.fatihaAyahHeard, result.ayahEnd ?? result.ayah);
      return;
    }

    const ayah = result.ayahEnd ?? result.ayah;
    const expected = result.surah === this.surahNow && this.isExpected(ayah);

    if (!expected) {
      if (!result.ambiguous && this.agreesWithProvisional(t, result.surah, ayah)) {
        // Two windows agree on the same unexpected place: the user really is there.
        this.switchSurah(result.surah, ayah);
      } else if (!result.ambiguous && result.surah !== this.surahNow && this.mayStartSurah(result.surah, ayah)) {
        // Another surah's opening, where a new surah can begin.
        this.switchSurah(result.surah);
      } else if (this.mayStartAnywhere()) {
        // Start of a rak'ah's recitation, or after finishing a surah: the user
        // may begin anywhere (another surah, or another ayah than the chosen
        // one). Hold it until a later window agrees; nothing plays meanwhile.
        // The same place again keeps the first sighting, so the wait isn't restarted.
        if (!this.nearProvisional(t, result.surah, ayah)) this.provisional = { surah: result.surah, ayah, t, word: null };
        this.unmatchedSpeechMs = 0;
        this.lastRecognitionMatched = true;
        if (this.state === 'PAUSED' || this.state === 'FATIHA' || this.state === 'GET_READY') {
          this.log({ t, kind: this.state === 'GET_READY' ? 'begin' : 'resume' });
          this.setState('LISTENING');
        }
        return;
      } else {
        // Mid-surah, somewhere unexpected: ignore it, never jump.
        this.unmatchedSpeechMs += unmatchedMs;
        this.lastRecognitionMatched = false;
        return;
      }
    }
    this.provisional = null;

    this.unmatchedSpeechMs = 0;
    this.lastRecognitionMatched = true;
    if (this.state === 'PAUSED' || this.state === 'FATIHA' || this.state === 'GET_READY') {
      this.log({ t, kind: this.state === 'GET_READY' ? 'begin' : 'resume' });
      this.setState('LISTENING');
    }
    this.confirm(t, ayah, result.transcript || transcript, result.coverage);
  }

  /** HintPlayer finished (or failed to) play the hint. */
  hintEnded(t: number) {
    if (this.state !== 'HINTING') return;
    this.lastSpeechAt = t; // the hint counts as activity for idle-ending
    this.spokeSinceHint = false;
    this.setState('LISTENING');
  }

  // ---- internals ----------------------------------------------------------

  private confirm(t: number, ayah: number, transcript: string, exactCoverage?: number) {
    const isNew = this.confirmedAyah === null || ayah !== this.confirmedAyah;
    // Recognised anywhere from the start of the run of hints: we know where they are again.
    const resumingHinted = this.chainStartAyah !== null && ayah >= this.chainStartAyah;
    const recitingAHintedAyah = resumingHinted && this.hintedAyah !== null && ayah <= this.hintedAyah;
    // A long ayah spans several windows, so coverage is measured on everything
    // heard since the ayah was first confirmed. Overlapping windows repeat
    // words; the coverage functions treat repeats as extras, not progress.
    if (isNew || recitingAHintedAyah) {
      // New ayah, or the user is reciting an ayah we just played: start fresh.
      this.confirmedAyah = ayah;
      this.heardForAyah = transcript;
      this.coverage = exactCoverage ?? this.cfg.coverage(this.words(ayah), transcript);
    } else {
      this.heardForAyah = `${this.heardForAyah} ${transcript}`;
      const cov = exactCoverage ?? this.cfg.coverage(this.words(ayah), this.heardForAyah);
      this.coverage = Math.max(this.coverage, cov);
    }
    this.confirmedAt = t;
    this.recitedSinceFatiha = true;
    if (!this.placedOnce) {
      // The night's surah is the one actually recited (the chosen one may differ, or be "any").
      this.placedOnce = true;
      this.session.surah = this.surahNow;
      this.session.startAyah = ayah;
    }

    if (this.hintBlockUntil !== null) {
      // Placed again (the hinted ayah, a later one, or one they went back to):
      // we know where they are, so the next stall gets a hint too.
      this.hintBlockUntil = null;
      this.hintedAyah = null;
      this.hintsInARow = 0;
      this.chainStartAyah = null;
    }

    // One entry per ayah, not one per look: there is a look every second, and an hour of those is too much to keep.
    const last = this.session.events.at(-1);
    if (last?.kind === 'confirmed' && last.surah === this.surahNow && last.ayah === ayah) last.coverage = round2(this.coverage);
    else this.log({ t, kind: 'confirmed', surah: this.surahNow, ayah, coverage: round2(this.coverage) });
  }

  /** A few ayahs contain "الله أكبر" (e.g. 29:45); do not pause on those. */
  private ayahContainsTakbir(result: RecognizerResult | null): boolean {
    if (!result || result.surah !== this.surahNow) return false;
    const a = result.ayahEnd ?? result.ayah;
    return this.words(a).join(' ').includes(TAKBIR);
  }

  private hintAllowed(t: number): boolean {
    if (this.state !== 'LISTENING') return false;
    if (this.confirmedAyah === null) return false;
    if (this.hintBlockUntil !== null) return this.chainAllowed();
    if (t - this.confirmedAt > this.cfg.recencyMs) return false;
    const next = this.nextHintAyah();
    if (next === null) return false;
    return this.cfg.canHint?.(this.surahNow, next) ?? true;
  }

  /**
   * After a hint the user stayed completely silent: play the ayah after the one
   * we just played. The position is still certain, because we played it. Any
   * speech since the hint means we no longer know where they are, so no.
   */
  private chainAllowed(): boolean {
    const h = this.hintedAyah;
    if (h === null || this.spokeSinceHint) return false;
    if (this.hintsInARow >= this.cfg.maxHintsInARow) return false;
    if (h >= this.ayahCount) return false; // that was the last ayah
    // After an ayah of prostration the silence is sujud al-tilawah.
    if (isSajdahAyah(this.surahNow, h)) return false;
    return this.cfg.canHint?.(this.surahNow, h + 1) ?? true;
  }

  /** Which ayah to play, or null if there is none. */
  private nextHintAyah(): number | null {
    if (this.confirmedAyah === null) return null;
    if (this.coverage >= this.cfg.finishedCoverage) {
      if (this.confirmedAyah >= this.ayahCount) return null; // last ayah
      // A finished ayah of prostration: the silence is sujud al-tilawah, not
      // forgetting. Stay quiet until the user confirms the next ayah themselves.
      if (isSajdahAyah(this.surahNow, this.confirmedAyah)) return null;
      return this.confirmedAyah + 1;
    }
    // Stopped partway: replay the ayah they lost.
    return this.confirmedAyah;
  }

  private fireHint(t: number) {
    const chained = this.hintBlockUntil !== null;
    const ayah = chained ? (this.hintedAyah === null ? null : this.hintedAyah + 1) : this.nextHintAyah();
    if (ayah === null) return;
    this.hintsInARow = chained ? this.hintsInARow + 1 : 1;
    if (!chained) this.chainStartAyah = ayah;
    this.hintBlockUntil = ayah;
    this.hintedAyah = ayah;
    this.log({ t, kind: 'hint', surah: this.surahNow, ayah });
    this.setState('HINTING');
    this.cb.willHint?.(this.surahNow, ayah);
    this.cb.playHint?.(this.surahNow, ayah);
  }

  /**
   * May the user be starting `surah` here? Only its first three ayahs, and only
   * at a natural point to begin a surah: after finishing the current one, or at
   * the start of a rak'ah (before any surah recitation since Al-Fatiha, which
   * includes the very start of the prayer).
   */
  private mayStartSurah(surah: number, ayah: number): boolean {
    if (surah === FATIHA_SURAH || ayah > OPENING_AYAHS || this.count(surah) === 0) return false;
    return this.mayStartAnywhere();
  }

  /**
   * A natural point to begin somewhere new: before any surah recitation since
   * Al-Fatiha (which includes the very start), or after finishing a surah.
   */
  private mayStartAnywhere(): boolean {
    const finishedHere =
      this.confirmedAyah !== null && this.confirmedAyah >= this.ayahCount && this.coverage >= this.cfg.finishedCoverage;
    return finishedHere || !this.recitedSinceFatiha;
  }

  /** Is this ayah of the current surah around where the user should be? */
  private isExpected(ayah: number): boolean {
    const anchor = this.confirmedAyah ?? this.startAyahNow;
    // Hints we played moved the user on, so "ahead" counts from the last one.
    const ahead = Math.max(anchor, this.hintedAyah ?? 0);
    return ayah >= anchor - SEARCH_BACK && ayah <= ahead + SEARCH_AHEAD;
  }

  /** Does a later window place the user where the search tentatively did? */
  private agreesWithProvisional(t: number, surah: number, ayah: number, word: number | null = null): boolean {
    const p = this.provisional;
    if (!p || !this.nearProvisional(t, surah, ayah) || t <= p.t) return false;
    if (ayah > p.ayah || t - p.t >= SEPARATE_WINDOWS_MS) return true;
    if (ayah === p.ayah && word !== null) {
      if (p.word === null) p.word = word;
      else if (word >= p.word + NEW_WORDS) return true;
    }
    return false;
  }

  /** Is this the tentative place (or just around it), seen recently enough to count? */
  private nearProvisional(t: number, surah: number, ayah: number): boolean {
    const p = this.provisional;
    if (!p) return false;
    if (t - p.t > PROVISIONAL_MS) {
      this.provisional = null;
      return false;
    }
    return surah === p.surah && ayah >= p.ayah - PROVISIONAL_BACK && ayah <= p.ayah + PROVISIONAL_AHEAD;
  }

  private switchSurah(surah: number, startAyah = 1) {
    this.surahNow = surah;
    this.startAyahNow = startAyah;
    this.confirmedAyah = null;
    this.coverage = 0;
    this.heardForAyah = '';
    this.hintBlockUntil = null;
    this.hintedAyah = null;
    this.hintsInARow = 0;
    this.chainStartAyah = null;
  }

  private pause(t: number) {
    this.log({ t, kind: 'takbir' });
    this.setState('PAUSED');
  }

  private setState(s: EngineState) {
    const prev = this.state;
    if (prev === s) return;
    this.state = s;
    this.cb.onStateChange?.(s, prev);
  }

  private log(e: SessionEvent) {
    this.session.events.push(e);
  }
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

/** Summary helpers for the Summary screen. */
export function summarize(session: Session) {
  const recited = new Set<number>();
  const hinted: number[] = [];
  for (const e of session.events) {
    if (e.kind === 'confirmed') recited.add(e.ayah);
    if (e.kind === 'hint') hinted.push(e.ayah);
  }
  return {
    recited: [...recited].sort((a, b) => a - b),
    hinted,
  };
}
