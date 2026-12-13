/** A lost connection must never leave half an ayah behind to be played as a hint. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cacheSurahAudio, isSurahAudioCached, missingAyahs } from '../src/data/AudioCache';

const w = vi.hoisted(() => ({ disk: new Map<string, number>(), get: (_url: string): { bytes: number; fails?: boolean } => ({ bytes: 5000 }) }));
vi.mock('expo-file-system', () => {
  class Directory {
    uri: string;
    exists = true;
    constructor(...p: (string | { uri: string })[]) {
      this.uri = p.map((x) => (typeof x === 'string' ? x : x.uri)).join('/');
    }
    create() {}
  }
  class File {
    uri: string;
    constructor(dir: { uri: string }, public name: string) {
      this.uri = `${dir.uri}/${name}`;
    }
    get parentDirectory() {
      return { uri: this.uri.slice(0, this.uri.lastIndexOf('/')) };
    }
    get exists() {
      return w.disk.has(this.uri);
    }
    get size() {
      return w.disk.get(this.uri) ?? 0;
    }
    delete() {
      w.disk.delete(this.uri);
    }
    async move(to: File) {
      w.disk.set(to.uri, w.disk.get(this.uri)!);
      w.disk.delete(this.uri);
    }
    // As on Android: straight into the file, so a failure leaves what had arrived.
    static async downloadFileAsync(url: string, to: File) {
      const r = w.get(url);
      w.disk.set(to.uri, r.bytes);
      if (r.fails) throw new Error('connection lost');
    }
  }
  return { Directory, File, Paths: { document: 'doc' } };
});
vi.mock('../src/data/qfClient', () => ({ isProxyConfigured: () => false, fetchRecitationByChapter: async () => [], resolveAudioUrl: (u: string) => u }));

beforeEach(() => {
  w.disk.clear();
  w.get = () => ({ bytes: 5000 });
});

describe('hint audio', () => {
  it('is kept once it is whole, under its own name', async () => {
    await cacheSurahAudio(7, 112, 4);
    expect(isSurahAudioCached(7, 112, 4)).toBe(true);
    expect([...w.disk.keys()].every((k) => k.endsWith('.mp3'))).toBe(true);
  });
  it('half a file is not audio: it is dropped, and fetched again next time', async () => {
    w.get = (url) => (url.includes('112003') ? { bytes: 3000, fails: true } : { bytes: 5000 });
    await expect(cacheSurahAudio(7, 112, 4)).rejects.toThrow('112:3');
    expect(missingAyahs(7, 112, 4)).toEqual([3]);
    expect([...w.disk.keys()].some((k) => k.endsWith('.part'))).toBe(false);
    w.get = () => ({ bytes: 5000 });
    await cacheSurahAudio(7, 112, 4);
    expect(isSurahAudioCached(7, 112, 4)).toBe(true);
  });
});
