export type Ayah = {
  surah: number;
  ayah: number;
  /** Uthmani text, for display. */
  text: string;
  /** Normalised simple text, for matching. */
  textClean: string;
  words: string[];
};

export type Appearance = 'system' | 'light' | 'dark';

export type Settings = {
  /** Daytime screens: follow the phone, or force light or dark. Prayer is always dark. */
  appearance: Appearance;
  hintDelayMs: number;
  /** Quran Foundation recitation id. */
  reciter: number;
  volume: number;
  hapticTick: boolean;
  /** End the session after this long with no recitation. */
  endAfterSilenceMs: number;
  /** Turn the screen brightness right down during prayer. */
  dimScreen: boolean;
  /** Together: glow over your city on the map while you pray. Opt-in; needs sign-in. */
  showOnMap: boolean;
  /** Where Fajr is calculated for: approximate location, or the time-zone city. */
  place: import('./prayer/fajr').Place | null;
};

export type SessionEvent =
  | { t: number; kind: 'confirmed'; surah: number; ayah: number; coverage: number }
  | { t: number; kind: 'hint'; surah: number; ayah: number }
  | { t: number; kind: 'takbir' | 'fatiha' | 'resume' | 'begin' };

export type Session = {
  id: string;
  startedAt: number;
  endedAt?: number;
  surah: number;
  startAyah: number;
  lastConfirmedAyah?: number;
  /** The surah `lastConfirmedAyah` belongs to, when the user moved on past the chosen one. */
  lastSurah?: number;
  /** Rak'ahs prayed (counted from Al-Fatiha after surah recitation). */
  rakahs?: number;
  events: SessionEvent[];
};

export type RevisionItem = { surah: number; ayah: number; addedAt: number; hintCount: number };
