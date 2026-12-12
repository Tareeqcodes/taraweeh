/**
 * Home's night arc (Night arc design, 11 Dec): Maghrib on the left, Fajr on
 * the right. The part of the night already gone is a solid amber line, the
 * rest a dotted one, and the moon sits at "now". The alarm, when it's on and
 * rings tonight, is a small lavender ring on the arc. Faint stars in dark mode.
 */
import Svg, { Circle, Path } from 'react-native-svg';
import { usePalette } from './useTheme';

type Props = {
  width: number;
  /** 0 (Maghrib) .. 1 (Fajr). */
  progress: number;
  /** Where the alarm rings, 0..1, or null. */
  alarm: number | null;
};

/** Room for the moon's glow around the arc, at the top and at either end. */
const PAD = 28;

/** Height for a given width: a half circle plus room for the moon's glow below its ends. */
export const arcHeight = (width: number) => Math.round(width / 2 + PAD);

const STARS: [number, number, number][] = [
  [0.3, 0.06, 1.4],
  [0.55, 0.02, 1.1],
  [0.72, 0.1, 1.5],
  [0.12, 0.2, 1.2],
  [0.88, 0.5, 1.1],
  [0.18, 0.55, 1],
];

export function NightArc({ width, progress, alarm }: Props) {
  const c = usePalette();
  const r = width / 2 - PAD;
  const cx = width / 2;
  const cy = PAD + r;
  const at = (p: number) => ({ x: cx - r * Math.cos(Math.PI * p), y: cy - r * Math.sin(Math.PI * p) });
  const arc = (from: number, to: number) => {
    const a = at(from);
    const b = at(to);
    return `M ${a.x} ${a.y} A ${r} ${r} 0 0 1 ${b.x} ${b.y}`;
  };
  const p = Math.min(1, Math.max(0, progress));
  const moon = at(p);
  const ring = alarm !== null ? at(Math.min(1, Math.max(0, alarm))) : null;

  return (
    <Svg width={width} height={arcHeight(width)} accessible={false}>
      {c.scheme === 'dark' &&
        STARS.map(([x, y, s], i) => <Circle key={i} cx={x * width} cy={y * arcHeight(width) + 8} r={s} fill={c.ink} opacity={0.35} />)}
      {/* Still to come: dotted. */}
      {p < 1 && <Path d={arc(p, 1)} stroke={c.muted} strokeOpacity={0.55} strokeWidth={2.5} strokeLinecap="round" strokeDasharray="0.1 9" fill="none" />}
      {/* Gone: solid amber. */}
      {p > 0.005 && <Path d={arc(0, p)} stroke={c.amber} strokeWidth={4} strokeLinecap="round" fill="none" />}
      {ring && <Circle cx={ring.x} cy={ring.y} r={5.5} fill={c.bg} stroke={c.lavender} strokeWidth={2.5} />}
      {/* The moon: a soft glow, then an amber crescent. */}
      <Circle cx={moon.x} cy={moon.y} r={24} fill={c.amber} opacity={0.2} />
      <Circle cx={moon.x} cy={moon.y} r={12.5} fill={c.amber} />
      <Circle cx={moon.x + 5} cy={moon.y - 4} r={10} fill={c.scheme === 'dark' ? '#2A2238' : '#F6E3C8'} />
    </Svg>
  );
}
