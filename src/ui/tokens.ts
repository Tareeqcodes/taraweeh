/**
 * Tahajjud Buddy design tokens, taken from the iOS design file.
 *
 * Two palettes: `day` (cream) and `night` (deep navy). Daytime screens follow
 * the System / Light / Dark setting; prayer screens always use `night`.
 */

export type Palette = {
  scheme: 'light' | 'dark';
  bg: string;
  /** Raised surfaces: cards, list rows. */
  surface: string;
  /** Quiet fills: chips, segmented controls, secondary buttons. */
  chip: string;
  /** Unfilled ticks, slider tracks. */
  track: string;
  /** Main text and the primary button fill. */
  ink: string;
  /** Text on top of `ink`. */
  onInk: string;
  text2: string;
  muted: string;
  faint: string;
  divider: string;
  border: string;
  /** Sticker badges: border and offset shadow colour. */
  sticker: string;
  amber: string;
  amberSoft: string;
  lavender: string;
  coral: string;
  successBg: string;
  successFg: string;
};

/** Accents shared by both palettes. */
const ACCENTS = {
  amber: '#FFB86B',
  lavender: '#B7A9FF',
  coral: '#FF7A4D',
} as const;

export const day: Palette = {
  scheme: 'light',
  bg: '#FBF7EE',
  surface: '#FFFFFF',
  chip: '#EFE9DC',
  track: '#E4DDCE',
  ink: '#1F1A3A',
  onInk: '#FBF7EE',
  text2: '#5A5470',
  muted: '#6B6580',
  faint: '#9A94AC',
  divider: '#E4DDCE',
  border: 'rgba(31,26,58,0.14)',
  sticker: '#1F1A3A',
  ...ACCENTS,
  amberSoft: '#FFE3C4',
  successBg: '#DCF5E8',
  successFg: '#1F6B4A',
};

export const night: Palette = {
  scheme: 'dark',
  bg: '#16132B',
  surface: '#221E40',
  chip: '#2C2752',
  track: '#37316A',
  ink: '#F4EFFF',
  onInk: '#16132B',
  text2: '#B9B2D6',
  muted: '#9A93B8',
  faint: '#8C86A8',
  divider: 'rgba(244,239,255,0.08)',
  border: 'rgba(244,239,255,0.12)',
  sticker: '#0B0918',
  ...ACCENTS,
  amberSoft: 'rgba(255,184,107,0.14)',
  successBg: 'rgba(120,220,170,0.14)',
  successFg: '#8FE0B8',
};

/** Paused state in prayer: a touch deeper than `night.bg`. */
export const NIGHT_DEEP = '#110E22';

/** Font family names, one per weight: custom fonts don't respond to fontWeight. */
export const F = {
  regular: 'Gabarito_400Regular',
  medium: 'Gabarito_500Medium',
  semibold: 'Gabarito_600SemiBold',
  bold: 'Gabarito_700Bold',
  extrabold: 'Gabarito_800ExtraBold',
  arabic: 'Amiri_400Regular',
  arabicBold: 'Amiri_700Bold',
  mono: 'JetBrainsMono_500Medium',
  monoBold: 'JetBrainsMono_700Bold',
} as const;

export const R = { sm: 10, md: 14, lg: 20, xl: 24, pill: 999 } as const;

/** Screen side padding used across the design. */
export const GUTTER = 24;
