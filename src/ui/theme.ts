import { StyleSheet } from 'react-native';

/** Dark by default: the app is used at 3 a.m. */
export const C = {
  bg: '#000000',
  surface: '#0E0F11',
  surface2: '#17191C',
  border: '#24272B',
  text: '#E8E6E1',
  dim: '#8A8C8F',
  faint: '#4A4C50',
  accent: '#C9A86A',
  danger: '#C46A5E',
};

/**
 * Uthmani Quran font. Add KFGQPC Uthmanic Script HAFS as
 * assets/fonts/UthmanicHafs.ttf, register it with the expo-font plugin in
 * app.json, then set this to 'UthmanicHafs'. Until then the system font is used.
 */
export const ARABIC_FONT: string | undefined = undefined;

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  pad: { padding: 20 },
  h1: { color: C.text, fontSize: 28, fontWeight: '600' },
  h2: { color: C.text, fontSize: 18, fontWeight: '600' },
  body: { color: C.text, fontSize: 16, lineHeight: 23 },
  dim: { color: C.dim, fontSize: 14 },
  card: { backgroundColor: C.surface, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 16 },
  button: { backgroundColor: C.accent, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  buttonText: { color: '#1A1408', fontSize: 17, fontWeight: '700' },
  ghost: { borderRadius: 14, paddingVertical: 14, alignItems: 'center', borderWidth: 1, borderColor: C.border },
  ghostText: { color: C.text, fontSize: 16 },
  arabic: { color: C.text, ...(ARABIC_FONT ? { fontFamily: ARABIC_FONT } : {}), fontSize: 24, writingDirection: 'rtl', textAlign: 'right' },
});
