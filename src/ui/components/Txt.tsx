import { Text, type TextProps, type TextStyle } from 'react-native';
import { F } from '../tokens';
import { usePalette } from '../useTheme';

/** Type scale from the design (Gabarito; Amiri for Arabic; JetBrains Mono for small caps labels). */
const VARIANTS = {
  /** Welcome headline: 40/42, -1.4. */
  display: { fontFamily: F.extrabold, fontSize: 40, lineHeight: 44, letterSpacing: -1.4 },
  /** Surah name on Home: 46/50, -1.6. */
  hero: { fontFamily: F.extrabold, fontSize: 46, lineHeight: 50, letterSpacing: -1.6 },
  /** The calm headline of the 2026 redesign ("A little stillness."): medium, tight. */
  headline: { fontFamily: F.medium, fontSize: 37, lineHeight: 41, letterSpacing: -1.5 },
  /** Small capitals above a section ("TONIGHT'S RECITATION"). */
  eyebrow: { fontFamily: F.medium, fontSize: 11, lineHeight: 15, letterSpacing: 1.2, textTransform: 'uppercase' },
  /** Screen titles ("Choose a surah"). */
  title: { fontFamily: F.extrabold, fontSize: 30, lineHeight: 36, letterSpacing: -1 },
  /** Prayer-state headings ("Listening"). */
  heading: { fontFamily: F.extrabold, fontSize: 28, lineHeight: 34, letterSpacing: -0.6 },
  /** Section and row titles. */
  h2: { fontFamily: F.bold, fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  lead: { fontFamily: F.regular, fontSize: 17, lineHeight: 26 },
  body: { fontFamily: F.medium, fontSize: 16, lineHeight: 22 },
  label: { fontFamily: F.semibold, fontSize: 14, lineHeight: 20 },
  small: { fontFamily: F.medium, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: F.semibold, fontSize: 11, lineHeight: 14 },
  /** Small caps labels such as "QURAN · NIGHT". */
  mono: { fontFamily: F.monoBold, fontSize: 10.5, lineHeight: 14, letterSpacing: 1.6, textTransform: 'uppercase' },
  arabic: { fontFamily: F.arabicBold, fontSize: 26, lineHeight: 40, writingDirection: 'rtl' },
} satisfies Record<string, TextStyle>;

export type TxtVariant = keyof typeof VARIANTS;

type Props = TextProps & {
  v?: TxtVariant;
  /** Text colour; defaults to the palette's ink. */
  color?: string;
  center?: boolean;
};

export function Txt({ v = 'body', color, center, style, ...rest }: Props) {
  const c = usePalette();
  return (
    <Text
      maxFontSizeMultiplier={1.6}
      {...rest}
      style={[VARIANTS[v], { color: color ?? c.ink }, center && { textAlign: 'center' }, style]}
    />
  );
}
