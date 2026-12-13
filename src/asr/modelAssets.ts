/**
 * Tilawi model and text assets (~104 MB), downloaded once and kept in the
 * document directory, so the app bundle stays small.
 *
 * The big files come in pieces: a piece is added to the file only once it has
 * arrived whole, so a lost connection or a closed app costs one piece at most
 * and the next try carries on from there. Each finished file is checked
 * against its published checksum before it is used.
 */
import { Directory, File, FileMode, Paths } from 'expo-file-system';

/** A fixed revision: pieces fetched days apart must belong to the same file. */
const REVISION = 'e9448a0e84f3adb64c28b7a8db501dd8e0e59a84';
const HF = `https://huggingface.co/muhdur/tilawi-fastconformer-quran/resolve/${REVISION}/`;
const PIECE = 8 * 1024 * 1024;

const FILES = {
  'quran.json': { size: 3186385, sha256: '6e6f31f642c701b49a1ba090311ca4c7a97c6a5b79a302712dff815a9d7b3d03' },
  'vocab.json': { size: 21062, sha256: 'c55877f3bff8bc3aaefc160e8c2fb88cb349088d092513d40210ccfe535e671b' },
  'quran_ctc_tokens.json': { size: 12211783, sha256: '96aa32d188d075598536fcbb936dc793466fce2a8da331e48f15932022f4dce8' },
  'fastconformer_full_mixed.onnx': { size: 88307366, sha256: '4767182cd92975869f81a7e32700b14ca2b04e8dc97a15ff220a8697f4639488' },
} as const;

export type ModelFile = keyof typeof FILES;
export const MODEL_FILES = Object.keys(FILES) as ModelFile[];
const TOTAL = MODEL_FILES.reduce((n, f) => n + FILES[f].size, 0);
/** For the screens that say how big the download is. */
export const MODEL_MB = Math.round(TOTAL / 1e6);

export function modelDir(): Directory {
  const d = new Directory(Paths.document, 'models', 'tilawi');
  if (!d.exists) d.create({ intermediates: true });
  return d;
}

export function modelFile(name: ModelFile): File {
  return new File(modelDir(), name);
}

const isWhole = (name: ModelFile) => {
  const f = modelFile(name);
  return f.exists && f.size === FILES[name].size;
};

export function modelAssetsReady(): boolean {
  return MODEL_FILES.every(isWhole);
}

const partOf = (name: ModelFile) => new File(modelDir(), `${name}.part`);
const sizeOf = (f: File) => (f.exists ? (f.size ?? 0) : 0);

/** 0..1 of everything, counting what earlier tries already brought in. */
export function modelProgress(): number {
  return MODEL_FILES.reduce((n, f) => n + (isWhole(f) ? FILES[f].size : Math.min(sizeOf(partOf(f)), FILES[f].size)), 0) / TOTAL;
}

/** Download whatever is missing, carrying on where the last try stopped. `onProgress` gets 0..1 over everything. */
export async function downloadModelAssets(onProgress?: (fraction: number) => void, signal?: AbortSignal): Promise<void> {
  for (const name of MODEL_FILES) {
    if (isWhole(name)) continue;
    const { size, sha256 } = FILES[name];
    const part = partOf(name);
    if (sizeOf(part) > size) part.delete();

    while (sizeOf(part) < size) {
      signal?.throwIfAborted();
      const from = sizeOf(part);
      const to = Math.min(size, from + PIECE) - 1;
      const before = modelProgress();
      const bytes = await fetchPiece(name, from, to, (n) => onProgress?.(before + n / TOTAL), signal);
      if (!part.exists) part.create();
      const handle = part.open(FileMode.Append);
      try {
        await handle.writeBytes(bytes);
      } finally {
        handle.close();
      }
    }

    if ((await part.digest('SHA-256')).toLowerCase() !== sha256) {
      part.delete();
      throw new Error(`${name} arrived damaged`);
    }
    const dest = modelFile(name);
    if (dest.exists) dest.delete();
    await part.move(dest);
  }
  onProgress?.(1);
}

async function fetchPiece(name: ModelFile, from: number, to: number, onBytes: (n: number) => void, signal?: AbortSignal): Promise<Uint8Array> {
  const piece = new File(modelDir(), `${name}.piece`);
  if (piece.exists) piece.delete();
  try {
    const task = File.createDownloadTask(HF + name, piece, {
      headers: { Range: `bytes=${from}-${to}` },
      // iOS's background service is slower, and a piece it still holds after the app
      // closes would be fetched twice. Leaving the app costs one piece instead.
      sessionType: 'foreground',
      onProgress: ({ bytesWritten }) => onBytes(bytesWritten),
      signal,
    });
    const got = await task.downloadAsync();
    // A server that ignored the range would send the whole file: the size tells.
    if (!got || got.size !== to - from + 1) throw new Error(`Download of ${name} was interrupted`);
    return await got.bytes();
  } finally {
    const left = new File(modelDir(), `${name}.piece`);
    if (left.exists) left.delete();
  }
}

export async function readJsonAsset<T>(name: ModelFile): Promise<T> {
  return JSON.parse(await modelFile(name).text()) as T;
}
