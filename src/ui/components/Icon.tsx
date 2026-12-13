/**
 * The design's icons, drawn with react-native-svg on a 24×24 grid.
 * Until the installed build includes react-native-svg, a small neutral dot is
 * shown instead, so nothing crashes.
 */
import { View } from 'react-native';
import { hasSvg } from '../optionalNative';

type Shape =
  | { t: 'path'; d: string }
  | { t: 'circle'; cx: number; cy: number; r: number }
  | { t: 'rect'; x: number; y: number; w: number; h: number; rx: number };

type IconDef = { shapes: Shape[]; filled?: boolean; stroke?: number };

const p = (d: string): Shape => ({ t: 'path', d });

const ICONS = {
  arrowRight: { shapes: [p('M5 12h14M13 6l6 6-6 6')], stroke: 2.6 },
  chevronLeft: { shapes: [p('M15 6l-6 6 6 6')], stroke: 2.2 },
  chevronRight: { shapes: [p('M9 6l6 6-6 6')], stroke: 2.4 },
  chevronDown: { shapes: [p('M6 9l6 6 6-6')], stroke: 2.6 },
  close: { shapes: [p('M6 6l12 12M18 6L6 18')], stroke: 2.2 },
  check: { shapes: [p('M5 12l5 5 9-10')], stroke: 2.8 },
  search: { shapes: [{ t: 'circle', cx: 11, cy: 11, r: 7 }, p('M20 20l-4-4')], stroke: 2.4 },
  sliders: {
    shapes: [p('M4 7h10M18 7h2M4 17h4M12 17h8'), { t: 'circle', cx: 16, cy: 7, r: 2 }, { t: 'circle', cx: 10, cy: 17, r: 2 }],
    stroke: 2,
  },
  mic: { shapes: [{ t: 'rect', x: 9, y: 2, w: 6, h: 12, rx: 3 }, p('M5 11a7 7 0 0 0 14 0M12 18v3')], stroke: 2.2 },
  speaker: { shapes: [p('M11 5L6 9H3v6h3l5 4V5z'), p('M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13')], stroke: 2.2 },
  play: { shapes: [p('M8 5v14l11-7z')], filled: true },
  moon: { shapes: [p('M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z')], filled: true },
  moonOutline: { shapes: [p('M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z')], stroke: 2 },
  sun: { shapes: [{ t: 'circle', cx: 12, cy: 12, r: 4 }, p('M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4')], stroke: 2 },
  path: { shapes: [{ t: 'circle', cx: 6, cy: 18, r: 2 }, { t: 'circle', cx: 18, cy: 6, r: 2 }, p('M8 18h6a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h6')], stroke: 2 },
  globe: { shapes: [{ t: 'circle', cx: 12, cy: 12, r: 9 }, p('M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18')], stroke: 2 },
  calendar: { shapes: [{ t: 'rect', x: 4, y: 5, w: 16, h: 15, rx: 3 }, p('M8 3v4M16 3v4M4 10h16')], stroke: 2 },
  revise: { shapes: [p('M3 12a9 9 0 1 0 3-6.7L3 8'), p('M3 3v5h5')], stroke: 2 },
  alarm: { shapes: [{ t: 'circle', cx: 12, cy: 13, r: 7.5 }, p('M12 9.5V13l2.5 1.8'), p('M4.5 4.5L2.5 6.5M19.5 4.5l2 2')], stroke: 1.9 },
  book: { shapes: [p('M3 5.5c3-1.6 6-1.6 9 0v13c-3-1.6-6-1.6-9 0z'), p('M21 5.5c-3-1.6-6-1.6-9 0v13c3-1.6 6-1.6 9 0z')], stroke: 1.8 },
  people: {
    shapes: [{ t: 'circle', cx: 9, cy: 8, r: 3 }, p('M3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5'), { t: 'circle', cx: 17, cy: 9, r: 2.4 }, p('M16 14.2c2.7.2 4.5 2 4.5 4.8')],
    stroke: 1.8,
  },
  droplet: { shapes: [p('M12 3.5c3.4 4 6 7.4 6 10.2a6 6 0 0 1-12 0c0-2.8 2.6-6.2 6-10.2z')], stroke: 1.8 },
  heart: { shapes: [p('M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z')], stroke: 1.8 },
} satisfies Record<string, IconDef>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 22, color, strokeWidth }: { name: IconName; size?: number; color: string; strokeWidth?: number }) {
  if (!hasSvg()) {
    return (
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: size / 3, height: size / 3, borderRadius: size, backgroundColor: color, opacity: 0.6 }} />
      </View>
    );
  }
  // Loaded lazily: importing react-native-svg throws when its native module is missing.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { default: Svg, Path, Circle, Rect } = require('react-native-svg') as typeof import('react-native-svg');
  const def: IconDef = ICONS[name];
  const paint = def.filled
    ? { fill: color }
    : { fill: 'none', stroke: color, strokeWidth: strokeWidth ?? def.stroke ?? 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      {def.shapes.map((s, i) =>
        s.t === 'path' ? (
          <Path key={i} d={s.d} {...paint} />
        ) : s.t === 'circle' ? (
          <Circle key={i} cx={s.cx} cy={s.cy} r={s.r} {...paint} />
        ) : (
          <Rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.rx} {...paint} />
        ),
      )}
    </Svg>
  );
}
