/**
 * The prayer's own words, heard in Tilawa's sound stream: "Allahu akbar", the
 * ruku and sujud tasbih, "sami' Allahu liman hamidah", "rabbana wa lakal hamd"
 * and the taslim.
 *
 * Tilawa follows Quran text and quietly skips these, but the prayer engine
 * needs them: a takbir means the user went into ruku (so silence after it is
 * not forgetting), and the tasbih means they are in ruku or sujud. So we spot
 * them ourselves, by their consonants (vowels are what a sleepy or fast
 * reciter blurs first).
 *
 * Pure TypeScript, unit-tested.
 */

export type PrayerPhrase = 'takbir' | 'ruku' | 'sujud' | 'tasmi' | 'tahmid' | 'taslim';

/** A sound Tilawa heard: one token of its inventory, and its frames (40 ms each). */
export type Sound = { p: string; start: number; end: number };

/** Consonants only, a doubled letter (shadda) once: what is left when vowels and word breaks blur. */
export function skeleton(sounds: string): string {
  let out = '';
  for (const ch of sounds) {
    if (ch < 'ء' || ch > 'ي') continue; // vowels a i u A I U, word break |, nasal ں, foreign ~
    if (out.at(-1) !== ch) out += ch;
  }
  return out;
}

/**
 * Each phrase by its consonants, with how many letters may differ. Takbir is
 * short and must match exactly ("Allahu kabira" and the like are Quran); the
 * long ones may be one letter off.
 */
const PHRASES: { phrase: PrayerPhrase; forms: string[]; slack: number }[] = [
  // Allahu akbar; the hamza of "akbar" is sometimes too quick to hear.
  { phrase: 'takbir', forms: ['لهءكبر', 'لهكبر'], slack: 0 },
  { phrase: 'ruku', forms: ['سبحنربلعظم'], slack: 1 },
  { phrase: 'sujud', forms: ['سبحنربلءعل'], slack: 1 },
  { phrase: 'tasmi', forms: ['سمعلهلمنحمده', 'سمعلهلمنحمد'], slack: 1 },
  { phrase: 'tahmid', forms: ['ربنولكلحمد'], slack: 1 },
  { phrase: 'taslim', forms: ['ءسلمعليكمورحمتله', 'سلمعليكمورحمتله'], slack: 1 },
];

/** Edit distance, stopping early once it exceeds `max`. */
function within(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return false;
    prev = cur;
  }
  return prev[b.length] <= max;
}

export type Spotted = { phrase: PrayerPhrase; startFrame: number; endFrame: number };

/** Recent consonants this far back are searched: longer than any phrase. */
const KEEP = 28;

export class PhraseSpotter {
  private letters: { ch: string; start: number; end: number }[] = [];

  /** New sounds, in order. Returns the phrases they complete. */
  push(sounds: Sound[]): Spotted[] {
    const found: Spotted[] = [];
    for (const s of sounds) {
      if (s.p.length !== 1 || s.p < 'ء' || s.p > 'ي') continue;
      const last = this.letters.at(-1);
      if (last?.ch === s.p) {
        last.end = s.end;
        continue;
      }
      this.letters.push({ ch: s.p, start: s.start, end: s.end });
      if (this.letters.length > KEEP) this.letters.shift();
      const hit = this.match();
      if (hit) {
        found.push(hit);
        this.letters = []; // each phrase once
      }
    }
    return found;
  }

  /** Does the stream now end with one of the phrases? */
  private match(): Spotted | null {
    const tail = this.letters.map((l) => l.ch).join('');
    for (const { phrase, forms, slack } of PHRASES) {
      for (const form of forms) {
        for (let len = form.length - slack; len <= form.length + slack; len++) {
          if (len < 1 || len > tail.length) continue;
          if (within(tail.slice(-len), form, slack)) {
            const first = this.letters[this.letters.length - len];
            return { phrase, startFrame: first.start, endFrame: this.letters[this.letters.length - 1].end };
          }
        }
      }
    }
    return null;
  }
}

/** Does this ayah's own text hold a phrase (e.g. "wa la-dhikru llahi akbar", 29:45)? Then it is recitation, not prayer. */
export function ayahHolds(ayahSounds: string, phrase: PrayerPhrase): boolean {
  const sk = skeleton(ayahSounds);
  const p = PHRASES.find((x) => x.phrase === phrase)!;
  return p.forms.some((f) => sk.includes(f));
}
