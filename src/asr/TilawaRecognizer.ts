/**
 * The recognizer: Tilawa (@tilawa/core, MIT), an on-device engine that
 * streams the audio and places the reciter word by word. It does only the
 * listening: the prayer engine still decides every hint.
 *
 * - Free recitation, `lite` model (25 MB) and its reference (8.5 MB), see
 *   asr/tilawa/assets.ts. Tilawa's usage reporting is off.
 * - Only `locked` places count: Tilawa stays `ambiguous` while the words so far
 *   fit more than one place in the Quran, and we stay silent with it.
 * - Tilawa skips the prayer's own phrases; asr/tilawa/phrases.ts spots them in
 *   its sound stream so a takbir into ruku still pauses the prayer engine.
 */
import type { PositionEvent, ReferenceAssetV3, Tilawa, TilawaSession } from '@tilawa/core';
import { ayahHolds, PhraseSpotter, type Sound } from './tilawa/phrases';
import { downloadModelAssets, modelAssetsReady } from './modelAssets';
import { MODEL_KEY, referenceFile, tilawaFile } from './tilawa/assets';
import type { PositionStream, Recognizer, RecognizerResult, StreamPlace, StreamTake } from './Recognizer';

const SAMPLE_RATE = 16000;
/** A phrase whose sounds Tilawa also placed as Quran words (this close in time) is recitation. */
const PHRASE_IS_QURAN_MS = 600;

type RefAyah = { s: string; a: string; w: string[]; p: string };

export class TilawaRecognizer implements Recognizer {
  readonly name = 'Tilawa lite';
  lastTranscript = '';
  private tilawa: Tilawa | null = null;
  private words = new Map<string, number>();
  private sounds = new Map<string, string>();

  async load(onProgress?: (fraction: number) => void) {
    if (this.tilawa) return;
    if (!modelAssetsReady()) await downloadModelAssets(onProgress);
    const reference = JSON.parse(await referenceFile().text()) as ReferenceAssetV3;
    for (const a of reference.ayahs as unknown as RefAyah[]) {
      this.words.set(`${a.s}:${a.a}`, a.w.length);
      this.sounds.set(`${a.s}:${a.a}`, a.p);
    }
    // Loaded here, not at the top: it starts onnxruntime's native side, which can fail (see TilawiRecognizer).
    const { createTilawa } = await import('@tilawa/core/react-native');
    const storage = {
      async get(key: string) {
        const f = tilawaFile(key);
        return f.exists ? await f.bytes() : null;
      },
      async put(key: string, bytes: Uint8Array) {
        const f = tilawaFile(key);
        if (!f.exists) f.create();
        f.write(bytes);
      },
      async delete(key: string) {
        const f = tilawaFile(key);
        if (f.exists) f.delete();
      },
      async keys() {
        return tilawaFile(MODEL_KEY).exists ? [MODEL_KEY] : [];
      },
      async size(key: string) {
        const f = tilawaFile(key);
        return f.exists ? (f.size ?? null) : null;
      },
    };
    this.tilawa = await createTilawa({
      tier: 'lite',
      reference,
      storage,
      // onnxruntime loads the model straight from the file, without the bytes crossing into JavaScript.
      pathOf: (key) => tilawaFile(key).uri,
      wordVerifier: false,
      telemetry: false,
      // Its sound stream, for the prayer phrases. TilawaStream empties it on every look, so it never grows.
      recordEvidence: true,
    });
  }

  openStream(): PositionStream {
    if (!this.tilawa) throw new Error('Tilawa is not loaded');
    return new TilawaStream(this.tilawa.startFreeRecitation(), this.words, this.sounds);
  }

  /** Windows are not how Tilawa listens: the prayer screen uses openStream(). */
  async recognize(): Promise<RecognizerResult | null> {
    return null;
  }

  coverage(): number {
    return 0;
  }
}

class TilawaStream implements PositionStream {
  private latest: PositionEvent | null = null;
  private placedKey = '';
  private placed: { at: number; key: string }[] = [];
  private spotter = new PhraseSpotter();
  /** Audio delivered so far (ms), and the controller's time at the end of each chunk, to turn Tilawa's clock into ours. */
  private audioMs = 0;
  private clock: { audioMs: number; at: number }[] = [];
  private closed = false;

  constructor(
    private session: TilawaSession,
    private words: Map<string, number>,
    private sounds: Map<string, string>,
  ) {
    session.subscribe((e) => {
      // Memorisation mistakes (checker events) are not used in prayer.
      if (e.type === 'position' && e.state === 'locked' && e.observed[0]) this.latest = e;
    });
  }

  push(pcm: Float32Array, at: number) {
    if (this.closed) return;
    this.audioMs += (pcm.length / SAMPLE_RATE) * 1000;
    this.clock.push({ audioMs: this.audioMs, at });
    if (this.clock.length > 600) this.clock.splice(0, 300);
    this.session.pushAudio(pcm, SAMPLE_RATE).catch((e: unknown) => {
      if (!this.closed) console.warn('Tilawa failed', e);
    });
  }

  /** Tilawa's audio clock to the controller's. Muted audio (hints) is never pushed, so the two drift apart: map, don't add. */
  private toController(audioMs: number): number {
    const c = this.clock.find((x) => x.audioMs >= audioMs) ?? this.clock.at(-1);
    return c ? c.at - (c.audioMs - audioMs) : 0;
  }

  take(): StreamTake {
    let place: StreamPlace | null = null;
    const e = this.latest;
    if (e) {
      const w = e.observed[0].word;
      const key = `${w.surah}:${w.ayah}:${w.word}`;
      if (key !== this.placedKey) {
        this.placedKey = key;
        const at = this.toController(e.timeMs);
        place = { surah: w.surah, ayah: w.ayah, word: w.word, wordCount: this.words.get(`${w.surah}:${w.ayah}`) ?? w.word, at };
        this.placed.push({ at, key: `${w.surah}:${w.ayah}` });
        if (this.placed.length > 50) this.placed.shift();
      }
    }

    // The sounds heard since the last look, for the prayer phrases. Taking them empties Tilawa's record.
    const fresh = this.session.evidence().splice(0);
    const sounds: Sound[] = fresh.flatMap((x) => x.phonemes);
    let phrase: StreamTake['phrase'] = null;
    for (const hit of this.spotter.push(sounds)) {
      const from = this.toController(hit.startFrame * 40) - PHRASE_IS_QURAN_MS;
      const to = this.toController((hit.endFrame + 1) * 40) + PHRASE_IS_QURAN_MS;
      // Tilawa placed those very sounds as Quran words, or the ayah being recited holds the phrase: recitation.
      const near = this.placed.filter((p) => p.at >= from && p.at <= to);
      const current = this.placed.at(-1)?.key;
      const inAyah = current !== undefined && ayahHolds(this.sounds.get(current) ?? '', hit.phrase);
      if (near.length === 0 && !inAyah) phrase = hit.phrase;
    }
    return { place, phrase };
  }

  close() {
    this.closed = true;
    this.session.dispose();
  }
}
