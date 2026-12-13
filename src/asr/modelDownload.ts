/**
 * The one-time model download, quietly in the background: it starts from
 * onboarding's first Begin (which says how big it is), runs while the user
 * sets up, and carries on by itself after a lost connection or a closed app.
 * On mobile data the user may choose to wait for Wi-Fi.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Network from 'expo-network';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { downloadModelAssets, modelAssetsReady, modelProgress } from './modelAssets';

type Phase =
  | 'idle'
  | 'downloading'
  /** Asked to wait for Wi-Fi, and there is none. */
  | 'needsWifi'
  /** No internet; carries on by itself when it returns. */
  | 'offline'
  /** Something else failed; tried again shortly. */
  | 'failed'
  | 'ready';

type ModelDownload = {
  /** The user pressed the button that says how big the download is. Nothing downloads before that. */
  agreed: boolean;
  wifiOnly: boolean;
  phase: Phase;
  /** 0..1 */
  progress: number;
};

export const useModelDownload = create<ModelDownload>()(
  persist((): ModelDownload => ({ agreed: false, wifiOnly: false, phase: 'idle', progress: 0 }), {
    name: 'model-download',
    storage: createJSONStorage(() => AsyncStorage),
    partialize: (s) => ({ agreed: s.agreed, wifiOnly: s.wifiOnly }) as ModelDownload,
  }),
);
const set = (patch: Partial<ModelDownload>): void => void useModelDownload.setState(patch);

/** Wait this long after a failure before trying again. */
const RETRY_MS = 15000;

let running: Promise<void> | null = null;
let abort: AbortController | null = null;
let retry: ReturnType<typeof setTimeout> | undefined;

const mustWait = (n: Network.NetworkState) => useModelDownload.getState().wifiOnly && n.type === Network.NetworkStateType.CELLULAR;

/** Start or carry on, if the user agreed and the connection allows it. Safe to call any time; never throws. */
export function continueModelDownload(): Promise<void> {
  if (running) return running;
  const mine = run().finally(() => {
    running = null;
  });
  running = mine;
  return mine;
}

async function run(): Promise<void> {
  clearTimeout(retry);
  if (modelAssetsReady()) return set({ phase: 'ready', progress: 1 });
  if (!useModelDownload.getState().agreed) return;
  const controller = new AbortController();
  abort = controller;
  try {
    const net = await Network.getNetworkStateAsync();
    set({ progress: modelProgress() });
    if (net.isConnected === false) return set({ phase: 'offline' });
    if (mustWait(net)) return set({ phase: 'needsWifi' });
    set({ phase: 'downloading' });
    await downloadModelAssets((progress) => {
      // Whole percents only: every screen showing this redraws on a change.
      if (Math.floor(progress * 100) !== Math.floor(useModelDownload.getState().progress * 100)) set({ progress });
    }, controller.signal);
    set({ phase: 'ready', progress: 1 });
  } catch (e) {
    const net = await Network.getNetworkStateAsync().catch(() => null);
    if (net && mustWait(net)) return set({ phase: 'needsWifi', progress: modelProgress() });
    console.warn('model download stopped', e);
    set({ phase: net?.isConnected === false ? 'offline' : 'failed', progress: modelProgress() });
    retry = setTimeout(() => void continueModelDownload(), RETRY_MS);
  } finally {
    abort = null;
  }
}

/** The user agreed to the download (a button that names its size). */
export async function agreeToModelDownload({ wifiOnly = false } = {}): Promise<void> {
  set({ agreed: true, wifiOnly });
  // A run that began under the old choice ends first; this one reads the new choice.
  await running;
  await continueModelDownload();
}

/** Keep the download going across launches, lost connections and returns to the app. */
export function watchModelDownload(): () => void {
  const go = () => void continueModelDownload();
  const stopHydration = useModelDownload.persist.hasHydrated() ? undefined : useModelDownload.persist.onFinishHydration(go);
  if (!stopHydration) go();
  const net = Network.addNetworkStateListener((n) => {
    if (mustWait(n)) abort?.abort(); // left Wi-Fi: stop before mobile data is spent
    else if (n.isConnected) go();
  });
  const app = AppState.addEventListener('change', (st) => st === 'active' && go());
  return () => {
    stopHydration?.();
    net.remove();
    app.remove();
  };
}
