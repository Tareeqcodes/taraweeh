/**
 * Where the sign-in is kept: the phone's own encrypted store (Keychain on
 * iPhone, Keystore on Android), which stays out of backups and never moves to
 * another phone. Used only by Supabase (src/auth/supabase.ts).
 *
 * The store is meant for small values and a sign-in is about 3 KB, so a value
 * is kept in pieces. How many is noted in ordinary storage. No note, no value:
 * iPhone keeps the Keychain after an app is deleted, and a fresh install must
 * start signed out.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

const PIECE = 1800;
/** Readable after the first unlock since the phone started: an alarm can open the app on a locked phone. */
const OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

const noteKey = (key: string) => `${key}.pieces`;
const pieceKey = (key: string, i: number) => `${key}.${i}`;

const count = async (key: string) => Number(await AsyncStorage.getItem(noteKey(key))) || 0;

async function write(key: string, value: string) {
  const before = await count(key);
  // Plain ASCII, so no letter or emoji is cut in two.
  const text = encodeURIComponent(value);
  const n = Math.ceil(text.length / PIECE);
  // The note goes first and returns last: saving cut short means signing in again, never a mix of two sign-ins.
  await AsyncStorage.removeItem(noteKey(key));
  for (let i = 0; i < n; i++) await SecureStore.setItemAsync(pieceKey(key, i), text.slice(i * PIECE, (i + 1) * PIECE), OPTIONS);
  await AsyncStorage.setItem(noteKey(key), String(n));
  for (let i = n; i < before; i++) await SecureStore.deleteItemAsync(pieceKey(key, i), OPTIONS);
}

async function read(key: string): Promise<string | null> {
  // Earlier versions kept it unencrypted: move it over, once.
  const old = await AsyncStorage.getItem(key);
  if (old !== null) {
    try {
      await write(key, old);
      await AsyncStorage.removeItem(key);
    } catch (e) {
      console.warn('[auth] could not move the sign-in yet', e); // still signed in; tried again next time
    }
    return old;
  }
  const n = await count(key);
  if (n === 0) return null;
  const pieces = await Promise.all(Array.from({ length: n }, (_, i) => SecureStore.getItemAsync(pieceKey(key, i), OPTIONS)));
  if (pieces.includes(null)) return null;
  return decodeURIComponent(pieces.join(''));
}

async function remove(key: string) {
  const n = await count(key);
  await AsyncStorage.multiRemove([key, noteKey(key)]);
  for (let i = 0; i < n; i++) await SecureStore.deleteItemAsync(pieceKey(key, i), OPTIONS);
}

/** One at a time: a refreshed sign-in can be saved while the old one is being read. */
let turn: Promise<unknown> = Promise.resolve();
function inTurn<T>(f: () => Promise<T>): Promise<T> {
  const mine = turn.then(f);
  turn = mine.catch(() => {});
  return mine;
}

export const secureStorage = {
  getItem: (key: string) =>
    inTurn(() => read(key)).catch((e) => {
      console.warn('[auth] could not read the sign-in', e);
      return null;
    }),
  setItem: (key: string, value: string) => inTurn(() => write(key, value)),
  removeItem: (key: string) => inTurn(() => remove(key)),
};
