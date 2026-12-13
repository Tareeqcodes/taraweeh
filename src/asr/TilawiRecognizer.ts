/**
 * Primary recognizer: Tilawi's fine-tuned FastConformer CTC model run on the
 * device with onnxruntime-react-native, plus the @tilawi/quran-asr matcher and
 * trust gate.
 */
import {
  arabicLetterCount,
  createAsrSession,
  detectSpeech,
  isTrustedChampion,
  judgeAttempt,
  MIN_TRUSTED_LETTERS,
  type AsrSession,
  type SessionRunner,
} from '@tilawi/quran-asr';
import { withoutBasmalah } from '../engine/basmalah';
import { words } from '../engine/normalize';
import { downloadModelAssets, modelAssetsReady, modelFile, readJsonAsset } from './modelAssets';
import type { AyahText, Heard, RecognizeOptions, Recognizer, RecognizerResult } from './Recognizer';

const SAMPLE_RATE = 16000;
/** Frames in the last second with tokens = the user was just speaking. */
const RECENT_MS = 1000;

export class TilawiRecognizer implements Recognizer {
  readonly name = 'Tilawi FastConformer';
  lastTranscript = '';
  lastHeard: Heard = { text: '', tokens: [], recentTokens: 0, tailSilenceMs: null };
  private session: AsrSession | null = null;
  private runner: SessionRunner | null = null;
  private blankId = 1024;

  async load(onProgress?: (fraction: number) => void) {
    if (this.session) return;
    if (!modelAssetsReady()) await downloadModelAssets(onProgress);

    // Loaded here, not at the top of the file: this package starts its native side
    // while it is being imported, and throws if that fails. At import time that
    // closes the whole app; here the prayer screen can show the problem instead.
    const { InferenceSession, Tensor } = await import('onnxruntime-react-native');

    // Several cores and full graph optimisation: inference time decides how quickly the app follows.
    const ort = await InferenceSession.create(modelFile('fastconformer_full_mixed.onnx').uri, {
      intraOpNumThreads: 4,
      graphOptimizationLevel: 'all',
    });
    const [audioName, lengthName] = ort.inputNames;
    const outName = ort.outputNames[0];

    const runner: SessionRunner = {
      async run(audio) {
        const feeds = {
          [audioName ?? 'audio_signal']: new Tensor('float32', audio, [1, audio.length]),
          [lengthName ?? 'length']: new Tensor('int64', BigInt64Array.from([BigInt(audio.length)]), [1]),
        };
        const out = await ort.run(feeds);
        const t = out[outName];
        const [, timeSteps, vocabSize] = t.dims as number[];
        return { logprobs: t.data as Float32Array, timeSteps, vocabSize };
      },
    };

    const [vocab, quranCtcTokens, quran] = await Promise.all([
      readJsonAsset<Record<string, string>>('vocab.json'),
      readJsonAsset<Record<string, number[]>>('quran_ctc_tokens.json'),
      readJsonAsset<unknown[]>('quran.json'),
    ]);
    this.runner = runner;
    this.session = createAsrSession(runner, { vocab, quranCtcTokens, quran, blankId: this.blankId });
    onProgress?.(1);
  }

  async recognize(pcm: Float32Array, opts: RecognizeOptions = {}): Promise<RecognizerResult | null> {
    const heard = await this.listen(pcm, opts);
    return heard ? this.identify(heard) : null;
  }

  async listen(pcm: Float32Array, opts: RecognizeOptions = {}): Promise<Heard | null> {
    if (!this.session || !this.runner) throw new Error('TilawiRecognizer not loaded');
    // The library's speech gate is a fixed -50 dBFS, which drops soft night-time
    // recitation before the model ever hears it. Follow the room instead:
    // 6 dB above its floor, but never stricter than the library default.
    const floor = opts.noiseFloorDb;
    const rmsThreshold = floor == null ? undefined : Math.max(0.0004, Math.min(0.003, 10 ** ((floor + 6) / 20)));
    if (!detectSpeech(pcm, rmsThreshold === undefined ? {} : { rmsThreshold })) {
      this.lastTranscript = '';
      this.lastHeard = { text: '', tokens: [], recentTokens: 0, tailSilenceMs: null };
      return null;
    }
    // Model only (fast). The whole-Quran search is identify(), run only when needed.
    const out = await this.runner.run(pcm);
    const greedy = this.session.decoder.decode(out.logprobs, out.timeSteps, out.vocabSize);
    this.lastTranscript = greedy.text ?? '';
    this.lastHeard = heardFrom(this.lastTranscript, greedy.tokenIds ?? [], out, (pcm.length / SAMPLE_RATE) * 1000, this.blankId);
    return this.lastHeard;
  }

  identify(heard: Heard): RecognizerResult | null {
    if (!this.session) return null;
    const text = heard.text;
    if (arabicLetterCount(text) < MIN_TRUSTED_LETTERS) return null;
    const m = this.session.db.bestJoint03Match(text);
    if (!m || !isTrustedChampion(m, text.replace(/ /g, '').length) || !m.surah || !m.ayah) return null; // trust gate said no
    return { surah: m.surah, ayah: m.ayah, ayahEnd: m.ayah_end ?? null, score: m.score, transcript: text };
  }

  ayahText(surah: number, ayah: number): AyahText | null {
    const v = this.session?.db.getVerse(surah, ayah);
    const words = withoutBasmalah(surah, ayah, v?.phoneme_words ?? []);
    return words.length ? { surah, ayah, words } : null;
  }

  /**
   * Share of expected words the reciter reached (correct or attempted), from
   * Tilawi's word-by-word judge.
   */
  coverage(expectedWords: string[], transcript: string): number {
    if (expectedWords.length === 0) return 0;
    const r = judgeAttempt(expectedWords, words(transcript));
    const reached = r.words.filter(
      (w) => w.expectedIndex !== null && w.operation !== 'unattempted' && w.operation !== 'omission',
    ).length;
    return reached / expectedWords.length;
  }
}

/** Where in the window the model emitted tokens: recent speech evidence for the silence clock. */
function heardFrom(
  text: string,
  tokens: number[],
  acoustic: { logprobs: Float32Array; timeSteps: number; vocabSize: number } | undefined,
  windowMs: number,
  blankId: number,
): Heard {
  if (!acoustic || acoustic.timeSteps === 0) return { text, tokens, recentTokens: 0, tailSilenceMs: null };
  const { logprobs, timeSteps, vocabSize } = acoustic;
  const frameMs = windowMs / timeSteps;
  let last = -1;
  let recent = 0;
  let prev = -1;
  for (let t = 0; t < timeSteps; t++) {
    let best = 0;
    let bestVal = logprobs[t * vocabSize];
    for (let v = 1; v < vocabSize; v++) {
      const x = logprobs[t * vocabSize + v];
      if (x > bestVal) {
        bestVal = x;
        best = v;
      }
    }
    if (best !== blankId && best !== prev) {
      last = t;
      if ((timeSteps - 1 - t) * frameMs <= RECENT_MS) recent++;
    }
    prev = best;
  }
  return { text, tokens, recentTokens: recent, tailSilenceMs: last < 0 ? null : (timeSteps - 1 - last) * frameMs };
}
