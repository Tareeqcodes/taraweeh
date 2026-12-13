/**
 * What the user is working towards: Juz 'Amma, one juz', one surah, or the
 * whole Quran. Progress counts what they recited since they chose it.
 * Plain functions, no React.
 */
import { JUZ_COUNT, juzOf, juzSpans, type Span } from '../data/juz';
import { SURAHS, surahInfo } from '../data/surahs';
import type { Recited } from './recited';

export type Goal = { kind: 'amma' | 'juz' | 'surah' | 'quran'; /** The juz' or surah; for the whole Quran, the juz' they began at. */ number?: number; /** The night it was chosen (see nightOfTime). */ since: number };

export type Progress = {
  title: string;
  /** "14 of 37" */
  label: string;
  /** 0..1 */
  fraction: number;
  /** Where to go on from; null when it's finished. */
  next: { surah: number; ayah: number } | null;
  /** The amber button. */
  button: string;
};

/** The app can miss an ayah it wasn't sure of, so a surah counts as recited at this share of its ayahs. */
const ENOUGH = 0.7;

const spansOf = (g: Goal): Span[] => {
  if (g.kind === 'amma') return juzSpans(JUZ_COUNT);
  if (g.kind === 'juz') return juzSpans(g.number ?? 1);
  if (g.kind === 'surah') return [{ surah: g.number ?? 1, from: 1, to: surahInfo(g.number ?? 1).ayahs }];
  return SURAHS.map((s) => ({ surah: s.number, from: 1, to: s.ayahs }));
};

export function goalTitle(g: Goal): string {
  if (g.kind === 'amma') return 'Juz ’Amma';
  if (g.kind === 'juz') return `Juz ${g.number}`;
  if (g.kind === 'surah') return surahInfo(g.number ?? 1).name;
  return 'The whole Quran';
}

export function goalProgress(g: Goal, recited: Recited): Progress {
  const spans = spansOf(g);
  const done = (s: number, a: number) => (recited[s]?.[a - 1] ?? 0) >= g.since;
  const countIn = (x: Span) => {
    let n = 0;
    for (let a = x.from; a <= x.to; a++) if (done(x.surah, a)) n++;
    return n;
  };
  const title = goalTitle(g);

  if (g.kind === 'amma') {
    // Short surahs, in whatever order they like: counted whole.
    const finished = spans.map((x) => countIn(x) >= Math.ceil((x.to - x.from + 1) * ENOUGH));
    const n = finished.filter(Boolean).length;
    const open = spans.filter((_, i) => !finished[i]);
    const begun = open.find((x) => countIn(x) > 0) ?? open[0];
    return {
      title,
      label: `${n} of ${spans.length}`,
      fraction: n / spans.length,
      next: begun ? { surah: begun.surah, ayah: after(begun, done) } : null,
      button: `Continue ${title}`,
    };
  }

  // Recited in order.
  const ayahs = spans.flatMap((x) => Array.from({ length: x.to - x.from + 1 }, (_, i) => ({ surah: x.surah, ayah: x.from + i })));
  const was = ayahs.map((a) => done(a.surah, a.ayah));

  if (g.kind === 'quran') {
    // From where they said they are, and only what follows on from it: Maryam
    // recited one night doesn't mean everything before it has been.
    const start = ayahs.findIndex((a) => juzOf(a.surah, a.ayah) === (g.number ?? 1) && a.surah !== AL_FATIHA);
    const reached = start + stretch(was.slice(start));
    const next = ayahs[reached] ?? null;
    return {
      title,
      label: next ? `Juz ${juzOf(next.surah, next.ayah)} of ${JUZ_COUNT}` : 'Complete',
      fraction: reached / ayahs.length,
      next,
      button: 'Continue tonight’s juz',
    };
  }

  const n = was.filter(Boolean).length;
  // From the beginning; or, begun partway, after the last ayah recited.
  let next: Progress['next'] = ayahs[stretch(was) || was.lastIndexOf(true) + 1] ?? null;
  // At the end, but much of it was never recited: back to the first part missed.
  if (!next && n < ayahs.length * ENOUGH) next = ayahs[was.indexOf(false)];
  return { title, label: next ? `${n} of ${ayahs.length} ayahs` : 'Complete', fraction: next ? n / ayahs.length : 1, next, button: `Continue ${title}` };
}

/** Recited in every rak'ah, so it's no sign of where someone is in the Quran. */
const AL_FATIHA = 1;
/** Ayahs in a row the app may have missed without it meaning the user stopped there. */
const MISSED = 10;

/** How far an unbroken stretch from the beginning goes (the index after its last ayah). */
function stretch(was: readonly boolean[]): number {
  let end = 0;
  for (let i = 0; i < was.length && i - end <= MISSED; i++) if (was[i]) end = i + 1;
  return end;
}

/** The ayah after the furthest one recited in this span (its first, if none). */
function after(x: Span, done: (s: number, a: number) => boolean): number {
  for (let a = x.to; a >= x.from; a--) if (done(x.surah, a)) return a + 1;
  return x.from;
}
