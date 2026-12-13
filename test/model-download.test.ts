/**
 * The one-time model download must survive a bad night: lost connections, a
 * closed app, damaged pieces, and a user who asked to wait for Wi-Fi.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const w = vi.hoisted(() => ({
  disk: new Map<string, Uint8Array>(),
  ranges: [] as string[],
  /** Set per test: what the server does with a request. */
  serve: (_name: string, from: number, to: number): Uint8Array => new Uint8Array(to - from + 1),
  net: { type: 'WIFI', isConnected: true },
  netListener: (_: object) => {},
}));

vi.mock('expo-file-system', () => {
  class Directory {
    exists = true;
    create() {}
  }
  class File {
    name: string;
    constructor(_dir: unknown, name: string) {
      this.name = name;
    }
    get exists() {
      return w.disk.has(this.name);
    }
    get size() {
      return w.disk.get(this.name)?.length ?? 0;
    }
    create() {
      w.disk.set(this.name, new Uint8Array());
    }
    delete() {
      w.disk.delete(this.name);
    }
    async move(to: File) {
      w.disk.set(to.name, w.disk.get(this.name)!);
      w.disk.delete(this.name);
    }
    async bytes() {
      return w.disk.get(this.name)!;
    }
    async digest() {
      // The right size stands in for the right checksum, unless the bytes were marked damaged (a 9).
      const b = w.disk.get(this.name)!;
      return b.includes(9) ? 'damaged' : CHECKSUMS[this.name.replace('.part', '')];
    }
    open() {
      return {
        writeBytes: async (b: Uint8Array) => {
          const old = w.disk.get(this.name)!;
          const out = new Uint8Array(old.length + b.length);
          out.set(old);
          out.set(b, old.length);
          w.disk.set(this.name, out);
        },
        close: () => {},
      };
    }
    static createDownloadTask(url: string, dest: File, o: { headers: { Range: string }; signal?: AbortSignal; onProgress?: (p: object) => void }) {
      return {
        downloadAsync: async () => {
          const name = url.split('/').pop()!;
          const [from, to] = o.headers.Range.replace('bytes=', '').split('-').map(Number);
          w.ranges.push(`${name} ${from}`);
          const b = w.serve(name, from, to);
          o.signal?.throwIfAborted();
          o.onProgress?.({ bytesWritten: b.length, totalBytes: b.length });
          w.disk.set(dest.name, b);
          return dest;
        },
      };
    }
  }
  return { Directory, File, FileMode: { Append: 'wa' }, Paths: { document: 'doc' } };
});
vi.mock('expo-network', () => ({
  NetworkStateType: { CELLULAR: 'CELLULAR', WIFI: 'WIFI' },
  getNetworkStateAsync: async () => w.net,
  addNetworkStateListener: (cb: (n: object) => void) => {
    w.netListener = cb;
    return { remove() {} };
  },
}));
vi.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove() {} }) } }));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } }));

const CHECKSUMS: Record<string, string> = {
  'quran.json': '6e6f31f642c701b49a1ba090311ca4c7a97c6a5b79a302712dff815a9d7b3d03',
  'vocab.json': 'c55877f3bff8bc3aaefc160e8c2fb88cb349088d092513d40210ccfe535e671b',
  'quran_ctc_tokens.json': '96aa32d188d075598536fcbb936dc793466fce2a8da331e48f15932022f4dce8',
  'fastconformer_full_mixed.onnx': '4767182cd92975869f81a7e32700b14ca2b04e8dc97a15ff220a8697f4639488',
};
const MODEL = 'fastconformer_full_mixed.onnx';
const good = (_n: string, from: number, to: number) => new Uint8Array(to - from + 1);

let assets: typeof import('../src/asr/modelAssets');
let dl: typeof import('../src/asr/modelDownload');
beforeEach(async () => {
  vi.resetModules();
  vi.useRealTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  w.disk.clear();
  w.ranges = [];
  w.serve = good;
  w.net = { type: 'WIFI', isConnected: true };
  assets = await import('../src/asr/modelAssets');
  dl = await import('../src/asr/modelDownload');
});

describe('downloading the model', () => {
  it('brings every file in whole and leaves nothing else behind', async () => {
    const seen: number[] = [];
    await assets.downloadModelAssets((p) => seen.push(p));
    expect(assets.modelAssetsReady()).toBe(true);
    expect([...w.disk.keys()].sort()).toEqual([...assets.MODEL_FILES].sort());
    expect(seen).toEqual([...seen].sort((a, b) => a - b)); // progress never goes backwards
    expect(seen.at(-1)).toBe(1);
  });

  it('carries on from the last whole piece after the connection drops', async () => {
    const cut = 24 * 1024 * 1024;
    w.serve = (n, from, to) => {
      if (n === MODEL && from === cut) throw new Error('connection lost');
      return good(n, from, to);
    };
    await expect(assets.downloadModelAssets()).rejects.toThrow('connection lost');
    const before = assets.modelProgress();
    expect(before).toBeGreaterThan(0.3);
    w.ranges = [];
    w.serve = good;
    await assets.downloadModelAssets();
    expect(w.ranges[0]).toBe(`${MODEL} ${cut}`);
    expect(assets.modelAssetsReady()).toBe(true);
  });

  it('never uses a damaged file', async () => {
    w.serve = (n, from, to) => good(n, from, to).fill(n === 'vocab.json' ? 9 : 0);
    await expect(assets.downloadModelAssets()).rejects.toThrow('damaged');
    expect(w.disk.has('vocab.json')).toBe(false);
    expect(w.disk.has('vocab.json.part')).toBe(false);
  });

  it('refuses a piece of the wrong size (a server that ignored the range)', async () => {
    w.serve = (n, from, to) => new Uint8Array(to - from + 100);
    await expect(assets.downloadModelAssets()).rejects.toThrow('interrupted');
  });
});

describe('when it downloads', () => {
  it('not before the user has agreed', async () => {
    await dl.continueModelDownload();
    expect(w.ranges).toEqual([]);
    await dl.agreeToModelDownload();
    expect(dl.useModelDownload.getState().phase).toBe('ready');
  });

  it('waits for Wi-Fi when asked to, and goes ahead when the user changes their mind', async () => {
    w.net = { type: 'CELLULAR', isConnected: true };
    await dl.agreeToModelDownload({ wifiOnly: true });
    expect(dl.useModelDownload.getState().phase).toBe('needsWifi');
    expect(w.ranges).toEqual([]);
    await dl.agreeToModelDownload();
    expect(dl.useModelDownload.getState().phase).toBe('ready');
  });

  it('stops when the phone leaves Wi-Fi, keeping what it has', async () => {
    dl.watchModelDownload();
    w.serve = (n, from, to) => {
      if (n === MODEL && from > 0) {
        w.net = { type: 'CELLULAR', isConnected: true };
        w.netListener(w.net);
      }
      return good(n, from, to);
    };
    await dl.agreeToModelDownload({ wifiOnly: true });
    expect(dl.useModelDownload.getState().phase).toBe('needsWifi');
    expect(w.ranges.filter((r) => r.startsWith(MODEL))).toHaveLength(2);
    expect(assets.modelProgress()).toBeGreaterThan(0.2);
  });

  it('says so when there is no internet', async () => {
    w.net = { type: 'NONE', isConnected: false };
    await dl.agreeToModelDownload();
    expect(dl.useModelDownload.getState().phase).toBe('offline');
  });
});
