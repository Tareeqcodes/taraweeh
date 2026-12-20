/**
 * Side by side, on the same real recitations:
 *  - ours: the app's whole prayer engine (TilawiRecognizer + PrayerController), fed in real time, as on a phone;
 *  - Tilawa: @tilawa/core free recitation, `lite` (what phones get) and `full`.
 *
 * Each take ends with 6 s of quiet, so our hint for the next ayah gets its chance.
 * Run: npm run compare   (after `npm run setup`). Results go to results.md and .cache/results.json.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';

const HERE = import.meta.dirname;
const CACHE = join(HERE, '.cache');
const APP = join(HERE, '../..');

vi.mock('expo-audio', () => ({
  setAudioModeAsync: async () => {},
  createAudioPlayer: () => ({ play() {}, pause() {}, remove() {}, replace() {}, addListener: () => ({ remove() {} }) }),
}));
vi.mock('../../src/asr/modelAssets', () => ({
  modelAssetsReady: () => true,
  downloadModelAssets: async () => {},
  modelFile: (n: string) => ({ uri: join(import.meta.dirname, '.cache/tilawi', n) }),
  readJsonAsset: async (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, '.cache/tilawi', n), 'utf8')),
}));
vi.mock('../../src/audio/HintPlayer', () => ({ HintPlayer: class { async play() {} release() {} } }));
// The trial recognizer's files: the model Tilawa's Node cache already holds, and the reference in its package.
vi.mock('../../src/asr/tilawa/assets', async () => {
  const { existsSync, readFileSync, statSync } = await import('node:fs');
  const { join } = await import('node:path');
  const dir = join(import.meta.dirname, '.cache/tilawa');
  const ref = join(import.meta.dirname, 'node_modules/@tilawa/core/assets/ref-v3.json');
  const file = (path: string) => ({
    get exists() { return existsSync(path); },
    get size() { return existsSync(path) ? statSync(path).size : 0; },
    uri: path,
    bytes: async () => new Uint8Array(readFileSync(path)),
    text: async () => readFileSync(path, 'utf8'),
  });
  return {
    MODEL_KEY: 'tilawa-v3-lite-c16-l256-int8@1/model.onnx',
    tilawaReady: () => true,
    downloadTilawa: async () => {},
    tilawaFile: (key: string) => file(join(dir, key)),
    referenceFile: () => file(ref),
  };
});

import { createTilawa } from '@tilawa/core/node';
import { TilawaRecognizer } from '../../src/asr/TilawaRecognizer';
import { TilawiRecognizer } from '../../src/asr/TilawiRecognizer';
import { PrayerController } from '../../src/engine/PrayerController';

type Seg = { surah: number; ayah: number; start: number; end: number; basmala: boolean };
type Case = { name: string; reciter: string; take: string; seconds: number; timeline: Seg[] };
type Place = { t: number; surah: number; ayah: number };
type Hint = { t: number; surah: number; ayah: number };

const SR = 16000;
const TAIL_S = 6;
/** ONLY=Alafasy-ikhlas,quiet runs just those recordings (a quick check). */
const only = process.env.ONLY?.split(',');
const cases: Case[] = (JSON.parse(readFileSync(join(CACHE, 'cases.json'), 'utf8')) as Case[]).filter((c) => !only || only.includes(c.name));
const audio = (c: Case) => {
  const b = readFileSync(join(CACHE, 'raw', c.name + '.raw'));
  const pcm = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const out = new Float32Array(pcm.length + TAIL_S * SR);
  out.set(pcm);
  for (let i = pcm.length; i < out.length; i++) out[i] = (Math.random() - 0.5) * 2e-4; // a quiet room, not digital zero
  return out;
};
const key = (s: number, a: number) => `${s}:${a}`;

/** How a run's placements and hints compare with what was really recited, and when. */
function score(c: Case, places: Place[], hints: Hint[] = []) {
  // A basmala counts as Al-Fatiha's first ayah only when Al-Fatiha follows it; before any other surah it is no ayah.
  const isBasmala = (s: Seg, i: number) => s.basmala || (s.surah === 1 && s.ayah === 1 && !(c.timeline[i + 1]?.surah === 1 && c.timeline[i + 1]?.ayah === 2));
  const truth = c.timeline.filter((s, i) => !isBasmala(s, i));
  const at = new Map(truth.map((s) => [key(s.surah, s.ayah), s]));
  const hasLaterBasmala = c.timeline.some(isBasmala);
  const changes = places.filter((p, i) => i === 0 || key(p.surah, p.ayah) !== key(places[i - 1].surah, places[i - 1].ayah));
  const wrong: string[] = [];
  for (const p of changes) {
    const k = key(p.surah, p.ayah);
    const seg = at.get(k);
    if (k === '1:1' && hasLaterBasmala) continue; // the basmala before a surah is 1:1's words: neither right nor wrong
    if (!seg) wrong.push(`${k}@${p.t.toFixed(1)}s (not recited)`);
    else if (seg.start > p.t + 0.5) wrong.push(`${k}@${p.t.toFixed(1)}s (before it began at ${seg.start.toFixed(1)}s)`);
  }
  const delays: number[] = [];
  let found = 0;
  const missed: string[] = [];
  for (const s of truth) {
    const first = places.find((p) => p.surah === s.surah && p.ayah === s.ayah && p.t >= s.start - 0.5);
    if (first) { found++; delays.push(first.t - s.start); } else missed.push(key(s.surah, s.ayah));
  }
  delays.sort((a, b) => a - b);
  // A hint is right when it is the ayah after the last one recited. Silence after a hint plays the one after that,
  // by design (SessionEngine.chainAllowed): right when the hint before it was right and nothing was recited between.
  let prevOk = false;
  const hintNotes = hints.map((h, i) => {
    const cur = [...truth].reverse().find((s) => s.start <= h.t);
    const next = cur ? (truth[truth.indexOf(cur) + 1] ?? { surah: cur.surah, ayah: cur.ayah + 1 }) : truth[0];
    const where = !cur ? 'before any recitation' : h.t < cur.end - 0.3 ? `in a pause inside ${key(cur.surah, cur.ayah)}` : `after ${key(cur.surah, cur.ayah)} ended`;
    const prev = hints[i - 1];
    const chained = prev && prev.surah === h.surah && h.ayah === prev.ayah + 1 && !truth.some((s) => s.start > prev.t && s.start < h.t);
    const ok = chained ? prevOk : !!next && h.surah === next.surah && h.ayah === next.ayah;
    const same = !chained && cur && h.surah === cur.surah && h.ayah === cur.ayah;
    prevOk = ok;
    const what = ok ? (chained ? 'right (silence went on, so the next)' : 'right: the next ayah') : same ? 'the same ayah again' : 'WRONG ayah';
    return `${key(h.surah, h.ayah)}@${h.t.toFixed(1)}s ${where}: ${what}`;
  });
  return {
    found,
    of: truth.length,
    wrong,
    missed,
    medianDelay: delays.length ? delays[Math.floor(delays.length / 2)] : null,
    hints: hintNotes,
  };
}

type Row = { engine: string; case: string; chosen?: number; secs: number; speed: string; result: ReturnType<typeof score>; extra: string; places: Place[]; hints?: Hint[] };
const rows: Row[] = [];

async function runTilawa(tier: 'lite' | 'full') {
  const tilawa = await createTilawa({ tier, telemetry: false, wordVerifier: false, cacheDir: join(CACHE, 'tilawa') });
  for (const c of cases) {
    const pcm = audio(c);
    const session = tilawa.startFreeRecitation();
    const places: Place[] = [];
    const mistakes: string[] = [];
    const states = new Set<string>();
    session.subscribe((e) => {
      if (e.type === 'position') {
        states.add(e.state);
        const w = e.observed[0]?.word;
        if (e.state === 'locked' && w) places.push({ t: e.timeMs / 1000, surah: w.surah, ayah: w.ayah });
      }
      if (e.type === 'checker' && e.state === 'confirmed') mistakes.push(`${e.errorClass} ${key(e.location.surah, e.location.ayah)}:${e.location.word}`);
    });
    const t0 = performance.now();
    for (let i = 0; i < pcm.length; i += 1600) void session.pushAudio(pcm.subarray(i, i + 1600), SR);
    await session.end();
    const ms = performance.now() - t0;
    session.dispose();
    rows.push({
      engine: `Tilawa ${tier}`,
      case: c.name,
      secs: c.seconds,
      speed: `${((ms / 1000 / (pcm.length / SR)) * 100).toFixed(1)}% of real time`,
      result: score(c, places),
      places,
      extra: [`states: ${[...states].join(', ')}`, mistakes.length ? `false mistakes: ${mistakes.join('; ')}` : 'no mistakes flagged'].join(' · '),
    });
  }
  await tilawa.dispose();
}

const TRIAL = 'Ours + Tilawa (trial)';
/** Ours, as the app runs it: our prayer engine with our recognizer, or with Tilawa listening (the trial). */
async function runOurs(c: Case, surah: number, trial = false) {
  const tilawi = new TilawiRecognizer();
  await tilawi.load(); // ayahText and the ayah counts come from our model's Quran text either way
  const rec = trial ? new TilawaRecognizer() : tilawi;
  await rec.load();
  const inferMs: number[] = [];
  if (!trial) {
    const listen = tilawi.listen!.bind(tilawi);
    tilawi.listen = async (...a) => { const t = performance.now(); try { return await listen(...a); } finally { inferMs.push(performance.now() - t); } };
  }
  const pcm = audio(c);
  const places: Place[] = [];
  const hints: Hint[] = [];
  const t0 = Date.now();
  const ayahCount = (s: number) => { let n = 0; while (tilawi.ayahText(s, n + 1)) n++; return n; };
  const textFor = (s: number) => Array.from({ length: ayahCount(s) }, (_, i) => ({ surah: s, ayah: i + 1, text: '', textClean: '', words: tilawi.ayahText(s, i + 1)!.words }));
  const ctl = new PrayerController({
    surah,
    startAyah: 1,
    ayahs: surah ? textFor(surah) : [],
    textFor,
    settings: { reciter: 7, hintDelayMs: 3000 } as never,
    recognizer: rec,
    surahAyahCount: ayahCount,
    canHint: () => true,
    onStatus: (s) => {
      const t = (Date.now() - t0) / 1000;
      if (s.fatihaAyah > 0) places.push({ t, surah: 1, ayah: s.fatihaAyah });
      else if (s.surah > 0 && s.lastSureAyah !== null) places.push({ t, surah: s.surah, ayah: s.lastSureAyah });
      if (s.state === 'HINTING' && s.hintingAyah !== null && hints.at(-1)?.ayah !== s.hintingAyah) hints.push({ t, surah: s.surah, ayah: s.hintingAyah });
    },
  });
  ctl.start();
  for (let i = 0; i < pcm.length; i += 1600) {
    const wait = t0 + i / 16 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    ctl.pushChunk(pcm.slice(i, i + 1600));
  }
  await new Promise((r) => setTimeout(r, 1500));
  ctl.end();
  inferMs.sort((a, b) => a - b);
  rows.push({
    engine: trial ? TRIAL : 'Ours',
    case: c.name,
    chosen: surah,
    secs: c.seconds,
    speed: trial ? 'streams (Tilawa lite)' : `${Math.round(inferMs[Math.floor(inferMs.length / 2)] ?? 0)} ms per 8 s window (median of ${inferMs.length})`,
    result: score(c, places, hints),
    places,
    hints,
    extra: `night saved as surah ${ctl.engine.session.surah} · Mac load ${loadavg()[0].toFixed(1)}`,
  });
}

/** The original 18 runs (Alafasy and Minshawi), then the new ones. */
function ourRuns(): [Case, number][] {
  const out: [Case, number][] = [];
  for (const c of cases) {
    out.push([c, 0]);
    if (c.take === 'full' && c.reciter !== 'Sudais') for (const s of [27, 67, 41, 1]) out.push([c, s]);
  }
  return out;
}

const order = (e: string) => ['Tilawa lite', 'Tilawa full', 'Ours', TRIAL].indexOf(e);

function report() {
  const line = (r: Row) => {
    const s = r.result;
    return `| ${r.case}${r.chosen ? ` (chose ${r.chosen})` : ''} | ${s.found}/${s.of}${s.missed.length ? ` (missed ${s.missed.join(', ')})` : ''} | ${s.wrong.length ? s.wrong.join('<br>') : '-'} | ${s.medianDelay === null ? '-' : s.medianDelay.toFixed(1) + ' s'} | ${s.hints.length ? s.hints.join('<br>') : '-'} | ${r.speed} | ${r.extra} |`;
  };
  const sum = (engine: string, filter = (r: Row) => !r.chosen, label = engine) => {
    const rs = rows.filter((r) => r.engine === engine && filter(r));
    const found = rs.reduce((n, r) => n + r.result.found, 0), of = rs.reduce((n, r) => n + r.result.of, 0);
    const wrong = rs.reduce((n, r) => n + r.result.wrong.length, 0);
    const delays = rs.map((r) => r.result.medianDelay).filter((d): d is number => d !== null).sort((a, b) => a - b);
    const wrongHints = rs.flatMap((r) => r.result.hints).filter((h) => h.includes('WRONG')).length;
    return `| ${label} | ${rs.length} | ${found}/${of} (${Math.round((found / Math.max(1, of)) * 100)}%) | ${wrong} | ${delays.length ? delays[Math.floor(delays.length / 2)].toFixed(1) + ' s' : '-'} | ${engine.startsWith('Ours') ? wrongHints : 'n/a'} |`;
  };
  const head = '| Recording | Ayahs found | Wrong places | Typical delay | Hints | Speed | Notes |\n|---|---|---|---|---|---|---|';
  const engines = [...new Set(rows.map((r) => r.engine))];
  const md = [
    `# Ours vs Tilawa: ${new Date().toISOString().slice(0, 10)}`,
    '',
    'Same real recitations (EveryAyah: Alafasy, Minshawi, Sudais), fed as one take each, ending in 6 s of quiet.',
    '"Wrong places" are any moment an engine said the reciter was at an ayah that was not recited, or before it began.',
    '"Typical delay" is the median time from an ayah starting to the engine placing the reciter there.',
    'Speed was measured on this Mac, not a phone. Tilawa runs on 1 thread; ours on 4.',
    '',
    '## Summary (each engine finding the surah itself)',
    '',
    '| Engine | Runs | Ayahs found | Wrong places | Typical delay | Wrong hints |',
    '|---|---|---|---|---|---|',
    ...engines.map((e) => sum(e)),
    sum('Ours', (r) => !!r.chosen, 'Ours, with a surah chosen (not comparable: Tilawa had no choice)'),
    sum(TRIAL, (r) => !!r.chosen, `${TRIAL}, with a surah chosen`),
    '',
    ...engines.flatMap((e) => [`## ${e}`, '', head, ...rows.filter((r) => r.engine === e).map(line), '']),
  ].join('\n');
  // A quick check (ONLY=...) writes beside the full results, never over them.
  writeFileSync(only ? join(CACHE, 'results-only.md') : join(HERE, 'results.md'), md);
  writeFileSync(join(CACHE, only ? 'results-only.json' : 'results.json'), JSON.stringify(rows, null, 1));
  console.log(md);
}

it('compares both engines on every recording', async () => {
  // ENGINES=trial runs only that one, keeping the others' last results (from .cache/results.json).
  const engines = (process.env.ENGINES ?? 'tilawa,ours,trial').split(',');
  if (engines.length < 3) {
    const prior: Row[] = JSON.parse(readFileSync(join(CACHE, 'results.json'), 'utf8'));
    const ran = (e: string) => (e.startsWith('Tilawa') ? engines.includes('tilawa') : e === 'Ours' ? engines.includes('ours') : engines.includes('trial'));
    for (const r of prior) {
      const c = cases.find((x) => x.name === r.case);
      if (c && r.places && !ran(r.engine)) rows.push({ ...r, result: score(c, r.places, r.hints ?? []) });
    }
  }
  if (engines.includes('tilawa')) {
    await runTilawa('lite');
    await runTilawa('full');
  }
  const runs: [Case, number, boolean][] = [
    ...(engines.includes('ours') ? ourRuns().map(([c, s]): [Case, number, boolean] => [c, s, false]) : []),
    ...(engines.includes('trial') ? ourRuns().map(([c, s]): [Case, number, boolean] => [c, s, true]) : []),
  ];
  const POOL = Number(process.env.POOL ?? 2);
  let next = 0;
  await Promise.all(Array.from({ length: POOL }, async () => { while (next < runs.length) { const [c, s, trial] = runs[next++]; await runOurs(c, s, trial); } }));
  rows.sort((a, b) => order(a.engine) - order(b.engine));
  report();
  expect(rows.length).toBeGreaterThan(0);
}, 60 * 60 * 1000);
