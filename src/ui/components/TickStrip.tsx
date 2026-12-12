import { View } from 'react-native';
import type { Palette } from '../tokens';
import { usePalette } from '../useTheme';

/**
 * One small tick per ayah: done ticks lavender, the current ayah a taller
 * amber tick, hinted ayahs coral, the rest a quiet track colour.
 * Long surahs shrink the ticks to fit the width instead of scrolling.
 */
export function TickStrip({
  count,
  current,
  doneUntil,
  hinted,
  doneSet,
  palette,
  colors,
  maxWidth = 300,
}: {
  count: number;
  /** Ayah to highlight (1-based), or none. */
  current?: number | null;
  /** Ayahs below this are drawn as done. Defaults to `current`. */
  doneUntil?: number | null;
  hinted?: ReadonlySet<number>;
  /** Exactly these ayahs are done (when they aren't one run from the start). */
  doneSet?: ReadonlySet<number>;
  /** Override (prayer screens pass the night palette). */
  palette?: Palette;
  /** Exact tick colours, for screens with their own tones (prayer, paused). */
  colors?: { done: string; current: string; rest: string; hinted?: string };
  maxWidth?: number;
}) {
  const themed = usePalette();
  const c = palette ?? themed;
  const done = doneUntil ?? current ?? 0;
  // 6 pt ticks with 4 pt gaps, shrunk so the strip never overflows.
  const slot = Math.min(10, maxWidth / Math.max(1, count));
  const w = Math.max(1.5, slot * 0.6);
  const gap = Math.max(0.5, slot - w);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ flexDirection: 'row', alignItems: 'center', height: 14, gap }}
    >
      {Array.from({ length: count }, (_, i) => {
        const n = i + 1;
        const isCurrent = n === current;
        const k = colors ?? { done: c.lavender, current: c.amber, rest: c.track, hinted: c.coral };
        const isHinted = !!hinted?.has(n);
        const isDone = doneSet ? doneSet.has(n) : n < done;
        const color = isHinted ? (k.hinted ?? c.coral) : isCurrent ? k.current : isDone ? k.done : k.rest;
        const tall = isCurrent || isHinted;
        return <View key={n} style={{ width: w, height: tall ? 14 : 8, borderRadius: w / 2, backgroundColor: color }} />;
      })}
    </View>
  );
}
