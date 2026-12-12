/**
 * Fallback recognizer: whisper.rn + tarteel-ai/whisper-base-ar-quran.
 *
 * Not wired up yet, on purpose: whisper.rn adds a large native dependency and
 * the model must first be converted to whisper.cpp (ggml) format. Day 1 gate:
 * if Tilawi fails "8 of 10 Al-Mulk ayahs confirmed, none wrong", then
 *   1. npx expo install whisper.rn
 *   2. convert tarteel-ai/whisper-base-ar-quran to ggml and host it
 *   3. implement load()/recognize() below with whisper.rn's initWhisper()
 *      and transcribeData(), then match the transcript to an ayah with
 *      QuranDB.matchVerse() from @tilawi/quran-asr (or own fuzzy matching)
 *   4. return null whenever the match score is below a strict threshold.
 */
import { normalizeArabic, wordCoverage, words } from '../engine/normalize';
import type { Recognizer, RecognizerResult } from './Recognizer';

export class WhisperRecognizer implements Recognizer {
  readonly name = 'Whisper (Quran)';
  lastTranscript = '';

  async load(): Promise<void> {
    throw new Error('WhisperRecognizer is not installed in this build; see WhisperRecognizer.ts');
  }

  async recognize(_pcm: Float32Array): Promise<RecognizerResult | null> {
    return null;
  }

  coverage(expectedWords: string[], transcript: string): number {
    return wordCoverage(expectedWords, words(normalizeArabic(transcript)));
  }
}
