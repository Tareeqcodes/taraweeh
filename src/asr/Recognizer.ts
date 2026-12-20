/**
 * Every speech recognizer implements this, so the engine can switch between
 * Tilawi and Whisper without other changes.
 */
import type { AyahText } from '../engine/tracker';
export type { AyahText };
export type RecognizerResult = {
  /** The same words fit another surah's opening too: not to be followed yet. */
  ambiguous?: boolean;
  surah: number;
  ayah: number;
  /** Last ayah when the window spans several ayahs, else null. */
  ayahEnd: number | null;
  score: number;
  transcript: string;
  /** 0..1 share of the (last) ayah's words reached, when the tracker knows it exactly. */
  coverage?: number;
};

/** What the model heard in one window, independent of any verse match. */
export type Heard = {
  /** What the model heard, normalised (the same spelling as `ayahText` words). */
  text: string;
  /** Model token ids, greedy CTC decode, in order. */
  tokens: number[];
  /** Tokens emitted in the last second of the window (recent speech evidence). */
  recentTokens: number;
  /** Milliseconds from the last emitted token to the end of the window, or null if none. */
  tailSilenceMs: number | null;
};


export type RecognizeOptions = {
  /** Current room level (dBFS): the speech gate follows it instead of a fixed level. */
  noiseFloorDb?: number | null;
};

/** A prayer phrase heard in the stream (see asr/tilawa/phrases.ts). */
export type StreamPhrase = 'takbir' | 'ruku' | 'sujud' | 'tasmi' | 'tahmid' | 'taslim';

/** Where a streaming recognizer has placed the reciter, on the controller's clock. */
export type StreamPlace = { surah: number; ayah: number; /** 1-based. */ word: number; wordCount: number; at: number };

/** What a stream heard since the last `take()`. */
export type StreamTake = {
  /** The latest new place (a word further on, or another ayah), or null when it hasn't moved. */
  place: StreamPlace | null;
  /** A prayer phrase completed since the last take (not inside recited Quran text). */
  phrase: StreamPhrase | null;
};

/**
 * A recognizer that follows the audio itself (Tilawa): the controller pushes
 * every chunk and asks where the reciter is, instead of handing it windows.
 */
export interface PositionStream {
  /** One mic chunk of 16 kHz mono PCM, and the controller's time at its end. */
  push(pcm: Float32Array, at: number): void;
  take(): StreamTake;
  close(): void;
}

export interface Recognizer {
  readonly name: string;
  /** Streaming recognizers: start following a new prayer. The controller then uses no windows. */
  openStream?(): PositionStream;
  load(onProgress?: (fraction: number) => void): Promise<void>;
  /**
   * Recognise one window of 16 kHz mono PCM. Returns null when nothing passes
   * the trust gate. The transcript is still useful for takbir detection, so
   * it is returned via `lastTranscript` even when the result is null.
   */
  recognize(pcm16kMono: Float32Array, opts?: RecognizeOptions): Promise<RecognizerResult | null>;
  readonly lastTranscript: string;
  /** Tokens heard in the last window (word-level tracking and speech evidence). */
  readonly lastHeard?: Heard;
  /**
   * Fast half of recognize(): run the model only and return what it heard
   * (null when the window holds no speech). Sets lastHeard and lastTranscript.
   */
  listen?(pcm16kMono: Float32Array, opts?: RecognizeOptions): Promise<Heard | null>;
  /** Slow half: find which ayah the heard text is, across the whole Quran (trust-gated). */
  identify?(heard: Heard): RecognizerResult | null;
  /** An ayah's words, for word-level tracking; null if unknown. */
  ayahText?(surah: number, ayah: number): AyahText | null;
  /**
   * Share of the expected ayah words (0..1) covered by what was heard.
   * `expectedWords` are normalised words of the ayah.
   */
  coverage(expectedWords: string[], transcript: string): number;
}
