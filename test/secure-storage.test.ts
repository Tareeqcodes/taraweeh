/** The sign-in on the phone: encrypted, whole, and gone when it should be. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { secureStorage } from '../src/auth/secureStorage';

const w = vi.hoisted(() => ({ plain: new Map<string, string>(), safe: new Map<string, string>(), failAfter: Infinity }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => w.plain.get(k) ?? null,
    setItem: async (k: string, v: string) => void w.plain.set(k, v),
    removeItem: async (k: string) => void w.plain.delete(k),
    multiRemove: async (ks: string[]) => ks.forEach((k) => w.plain.delete(k)),
  },
}));
vi.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
  getItemAsync: async (k: string) => w.safe.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => {
    if (!/^[\w.-]+$/.test(k) || v.length > 2048) throw new Error('refused by the phone');
    if (--w.failAfter < 0) throw new Error('app closed');
    w.safe.set(k, v);
  },
  deleteItemAsync: async (k: string) => void w.safe.delete(k),
}));

const KEY = 'sb-project-auth-token';
const session = (token: string, size = 3000) => JSON.stringify({ access_token: token.repeat(size / token.length), user: { name: 'طارق 🌙' } });

beforeEach(() => {
  w.plain.clear();
  w.safe.clear();
  w.failAfter = Infinity;
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('the saved sign-in', () => {
  it('comes back exactly, names and emoji included, and is never in plain storage', async () => {
    await secureStorage.setItem(KEY, session('a'));
    expect(await secureStorage.getItem(KEY)).toBe(session('a'));
    expect([...w.plain.values()].join('')).not.toContain('aaaa');
  });
  it('a shorter one replaces a longer one completely', async () => {
    await secureStorage.setItem(KEY, session('a', 9000));
    await secureStorage.setItem(KEY, session('b', 100));
    expect(await secureStorage.getItem(KEY)).toBe(session('b', 100));
    expect([...w.safe.values()].join('')).not.toContain('aaaa');
  });
  it('people already signed in stay signed in, and the old copy goes', async () => {
    w.plain.set(KEY, session('old'));
    expect(await secureStorage.getItem(KEY)).toBe(session('old'));
    expect(w.plain.has(KEY)).toBe(false);
    expect(await secureStorage.getItem(KEY)).toBe(session('old'));
  });
  it('if the phone refuses to store it, they stay signed in and it is tried again', async () => {
    w.plain.set(KEY, session('old'));
    w.failAfter = 0;
    expect(await secureStorage.getItem(KEY)).toBe(session('old'));
    w.failAfter = Infinity;
    expect(await secureStorage.getItem(KEY)).toBe(session('old'));
    expect(w.plain.has(KEY)).toBe(false);
  });
  it('signing out leaves nothing', async () => {
    await secureStorage.setItem(KEY, session('a'));
    await secureStorage.removeItem(KEY);
    expect(w.plain.size + w.safe.size).toBe(0);
  });
  it('a fresh install is signed out, though an iPhone remembers the Keychain', async () => {
    await secureStorage.setItem(KEY, session('a'));
    w.plain.clear(); // the app was deleted and installed again
    expect(await secureStorage.getItem(KEY)).toBeNull();
  });
  it('saving cut short signs them out rather than mixing two sign-ins', async () => {
    await secureStorage.setItem(KEY, session('a', 9000));
    w.failAfter = 1;
    await expect(secureStorage.setItem(KEY, session('b', 9000))).rejects.toThrow('app closed');
    w.failAfter = Infinity;
    expect(await secureStorage.getItem(KEY)).toBeNull();
    await secureStorage.setItem(KEY, session('c'));
    expect(await secureStorage.getItem(KEY)).toBe(session('c'));
  });
});
