/**
 * Tilawi model and text assets (~110 MB), downloaded once on first run and
 * kept in the document directory, so the app bundle stays small.
 */
import { Directory, File, Paths } from 'expo-file-system';

const HF = 'https://huggingface.co/muhdur/tilawi-fastconformer-quran/resolve/main/';

export const MODEL_FILES = [
  'fastconformer_full_mixed.onnx',
  'vocab.json',
  'quran_ctc_tokens.json',
  'quran.json',
] as const;
export type ModelFile = (typeof MODEL_FILES)[number];

export function modelDir(): Directory {
  const d = new Directory(Paths.document, 'models', 'tilawi');
  if (!d.exists) d.create({ intermediates: true });
  return d;
}

export function modelFile(name: ModelFile): File {
  return new File(modelDir(), name);
}

export function modelAssetsReady(): boolean {
  return MODEL_FILES.every((f) => {
    const file = modelFile(f);
    return file.exists && (file.size ?? 0) > 0;
  });
}

/** Download any missing assets. `onProgress` gets 0..1 over all files. */
export async function downloadModelAssets(onProgress?: (fraction: number) => void): Promise<void> {
  const missing = MODEL_FILES.filter((f) => {
    const file = modelFile(f);
    return !file.exists || !(file.size ?? 0);
  });
  let done = 0;
  for (const name of missing) {
    const dest = modelFile(name);
    const partial = new File(modelDir(), `${name}.part`);
    if (partial.exists) partial.delete();
    const task = File.createDownloadTask(HF + name, partial, {
      onProgress: ({ bytesWritten, totalBytes }) => {
        const frac = totalBytes > 0 ? bytesWritten / totalBytes : 0;
        onProgress?.((done + frac) / missing.length);
      },
    });
    const file = await task.downloadAsync();
    if (!file) throw new Error(`Download of ${name} was interrupted`);
    if (dest.exists) dest.delete();
    partial.move(dest);
    done++;
    onProgress?.(done / missing.length);
  }
  onProgress?.(1);
}

export async function readJsonAsset<T>(name: ModelFile): Promise<T> {
  return JSON.parse(await modelFile(name).text()) as T;
}
