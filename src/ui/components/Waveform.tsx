import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';

/** Bar heights from the design (Welcome): six bars, tallest in the middle. */
const DEFAULT_HEIGHTS = [30, 54, 72, 44, 62, 26];

/**
 * The "dancing" microphone bars. Each bar breathes between 30% and 100% of its
 * height, staggered by 150 ms like the design. Pass `active={false}` to rest.
 */
export function Waveform({
  color,
  heights = DEFAULT_HEIGHTS,
  barWidth = 8,
  gap = 6,
  active = true,
}: {
  color: string;
  heights?: number[];
  barWidth?: number;
  gap?: number;
  active?: boolean;
}) {
  const [values] = useState(() => heights.map(() => new Animated.Value(active ? 0.3 : 0.45)));

  // Respect the phone's Reduce Motion setting: bars stay still.
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => alive && setReduceMotion(v));
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  const animate = active && !reduceMotion;

  useEffect(() => {
    if (!animate) {
      values.forEach((v) => v.setValue(0.45));
      return;
    }
    const loops = values.map((v, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 150),
          Animated.timing(v, { toValue: 1, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
          Animated.timing(v, { toValue: 0.3, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        ]),
      ),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [animate, values]);

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ flexDirection: 'row', alignItems: 'center', gap }}
    >
      {heights.map((h, i) => (
        <Animated.View
          key={i}
          style={{ width: barWidth, height: h, borderRadius: barWidth / 2, backgroundColor: color, transform: [{ scaleY: values[i] }] }}
        />
      ))}
    </View>
  );
}
