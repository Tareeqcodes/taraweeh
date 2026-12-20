/**
 * Tilawa's files (about 33 MB): the `lite` model phones get and its Quran
 * reference, from tilawa.dev, checked against the checksums @tilawa/core
 * ships with. They download with the rest of the speech files
 * (asr/modelAssets.ts); this says what they are and where they live.
 */
import { MODEL_REGISTRY, REFERENCE } from '@tilawa/core';
import { Directory, File, Paths } from 'expo-file-system';

/** Where @tilawa/core's files live. A mirror of it can replace this later. */
export const TILAWA_BASE = 'https://tilawa.dev/v3/';

const lite = MODEL_REGISTRY.tiers.find((t) => t.tier === 'lite')!;

/** @tilawa/core's key for the model in storage; our path for it follows the key. */
export const MODEL_KEY = `${lite.id}@${lite.version}/${lite.manifest.file}`;

export const TILAWA_ASSETS = [
  { key: MODEL_KEY, name: 'Tilawa model', url: `${TILAWA_BASE}${lite.base}${lite.manifest.file}`, size: lite.bytes, sha256: lite.sha256 },
  { key: REFERENCE.path, name: 'Tilawa Quran reference', url: TILAWA_BASE + REFERENCE.path, size: REFERENCE.bytes, sha256: REFERENCE.sha256 },
];

export function tilawaDir(): Directory {
  const d = new Directory(Paths.document, 'models', 'tilawa');
  if (!d.exists) d.create({ intermediates: true });
  return d;
}

/** A storage key as a file: `a@1/model.onnx` becomes `a@1__model.onnx`, one folder deep. */
export function tilawaFile(key: string): File {
  return new File(tilawaDir(), key.replace(/\//g, '__'));
}

export const referenceFile = () => tilawaFile(REFERENCE.path);
