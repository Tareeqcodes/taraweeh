// Builds the test recordings: real EveryAyah recitations joined into prayer-like takes, as 16 kHz mono float32,
// plus a timeline of which ayah plays when, and our speech model (checked against the app's checksums).
// Run: node prepare.mjs   (needs curl, ffmpeg and ffprobe)
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const here = import.meta.dirname;
const mp3Dir = join(here, '.cache/mp3');
const rawDir = join(here, '.cache/raw');
mkdirSync(mp3Dir, { recursive: true });
mkdirSync(rawDir, { recursive: true });

const RECITERS = { Alafasy: 'Alafasy/mp3', Minshawi: 'Minshawi/Murattal/mp3', Sudais: 'Sudais/mp3' };
const range = (s, a, b) => Array.from({ length: b - a + 1 }, (_, i) => String(s).padStart(3, '0') + String(a + i).padStart(3, '0'));
const BSM = '001001';
/** Each take: the ayahs in order. These are the takes of the original 18-run test, plus a few harder ones. */
const TAKES = {
  full: [BSM, ...range(1, 2, 7), BSM, ...range(67, 1, 2)], // Al-Fatiha, then Al-Mulk 1-2: a rak'ah
  naml: ['027059'],
  hashr: [BSM, ...range(59, 1, 2)],
  ikhlas: [BSM, ...range(112, 1, 4)],
  yasin: [BSM, ...range(36, 1, 5)],
  rahman: [BSM, ...range(55, 1, 16)], // includes the first two of the refrain (55:13, 55:16)
};

function run(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')}\n${r.stderr}`);
  return r.stdout;
}
const duration = (f) => Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).trim());

function fetchAyah(reciter, code) {
  const f = join(mp3Dir, `${reciter}-${code}.mp3`);
  if (!existsSync(f)) run('curl', ['-sf', '-m', '60', '-o', f, `https://verses.quran.com/${RECITERS[reciter]}/${code}.mp3`]);
  return f;
}

/** Joins the ayahs; `noisy` adds a phone-like band limit and pink noise (a fan in the room, about 15 dB below the voice). */
function build(name, files, noisy = false) {
  const list = join(rawDir, `${name}.txt`);
  writeFileSync(list, files.map((f) => `file '${f}'`).join('\n'));
  const out = join(rawDir, `${name}.raw`);
  const filter = noisy
    ? ['-f', 'lavfi', '-i', 'anoisesrc=color=pink:amplitude=0.04:sample_rate=16000', '-filter_complex', '[0:a]aresample=16000,highpass=f=200,lowpass=f=3800[v];[v][1:a]amix=inputs=2:duration=first:normalize=0']
    : [];
  run('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, ...filter, '-ar', '16000', '-ac', '1', '-f', 'f32le', out]);
}

const cases = [];
for (const reciter of Object.keys(RECITERS)) {
  for (const [take, codes] of Object.entries(TAKES)) {
    const files = codes.map((c) => fetchAyah(reciter, c));
    let at = 0;
    const timeline = codes.map((c, i) => {
      const len = duration(files[i]);
      const seg = { surah: Number(c.slice(0, 3)), ayah: Number(c.slice(3)), start: at, end: at + len, basmala: c === BSM && i > 0 };
      at += len;
      return seg;
    });
    build(`${reciter}-${take}`, files);
    cases.push({ name: `${reciter}-${take}`, reciter, take, seconds: at, timeline });
    if (take === 'full') {
      build(`${reciter}-full-noisy`, files, true);
      cases.push({ name: `${reciter}-full-noisy`, reciter, take: 'full-noisy', seconds: at, timeline });
    }
  }
}
// No recitation at all: a quiet room. Nothing should be placed.
run('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'anoisesrc=color=brown:amplitude=0.01:sample_rate=16000:duration=30', '-ar', '16000', '-ac', '1', '-f', 'f32le', join(rawDir, 'quiet-room.raw')]);
cases.push({ name: 'quiet-room', reciter: '-', take: 'quiet-room', seconds: 30, timeline: [] });
writeFileSync(join(here, '.cache/cases.json'), JSON.stringify(cases, null, 1));

// Our speech model: the same files, revision and checksums the app downloads (src/asr/modelAssets.ts). Copied from a
// folder that already has them (OUR_MODEL_DIR, the simulator backup in Documents, or an iOS simulator), and only
// downloaded when none does; checked against the app's checksums either way.
const assets = readFileSync(join(here, '../../src/asr/modelAssets.ts'), 'utf8');
const revision = assets.match(/const REVISION = '([0-9a-f]+)'/)[1];
const files = [...assets.matchAll(/'([\w.]+)': \{ size: (\d+), sha256: '([0-9a-f]+)' \}/g)].map((m) => ({ name: m[1], size: Number(m[2]), sha256: m[3] }));
const ours = join(here, '.cache/tilawi');
mkdirSync(ours, { recursive: true });
const sims = join(homedir(), 'Library/Developer/CoreSimulator/Devices');
const hasModel = (d) => !!d && existsSync(join(d, 'fastconformer_full_mixed.onnx'));
const simDir = [process.env.OUR_MODEL_DIR, join(homedir(), 'Documents/tahajjud-buddy-simulator-backup-13dec/Documents/models/tilawi')].find(hasModel)
  ?? (existsSync(sims) ? run('find', [sims, '-maxdepth', '10', '-type', 'd', '-path', '*/Documents/models/tilawi']).split('\n').find(hasModel) : undefined);
const sha256 = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
for (const { name, size, sha256: want } of files) {
  const f = join(ours, name);
  if (existsSync(f) && statSync(f).size === size && sha256(f) === want) continue;
  if (simDir && existsSync(join(simDir, name))) copyFileSync(join(simDir, name), f);
  else run('curl', ['-sfL', '-m', '900', '-o', f, `https://huggingface.co/muhdur/tilawi-fastconformer-quran/resolve/${revision}/${name}`]);
  if (sha256(f) !== want) throw new Error(`${name}: checksum does not match the app's`);
}
console.log(`${cases.length} recordings ready; our model files: ${readdirSync(ours).join(', ')}`);
