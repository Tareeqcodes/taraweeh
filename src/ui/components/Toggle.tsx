import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable } from 'react-native';
import { usePalette } from '../useTheme';

/**
 * The design's switch: 50×30 pill, ink when on, amber knob. Same look on iOS and Android.
 * Together's "Show me on the map" uses lavender with a navy knob (onColor / knobColor).
 */
export function Toggle({
  value,
  onChange,
  accessibilityLabel,
  onColor,
  knobColor,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
  accessibilityLabel: string;
  onColor?: string;
  knobColor?: string;
}) {
  const c = usePalette();
  const [x] = useState(() => new Animated.Value(value ? 1 : 0));
  useEffect(() => {
    Animated.timing(x, { toValue: value ? 1 : 0, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [value, x]);
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value }}
      hitSlop={8}
      style={{ width: 50, height: 30, borderRadius: 15, padding: 3, backgroundColor: value ? (onColor ?? c.ink) : c.track }}
    >
      <Animated.View
        style={{
          width: 24,
          height: 24,
          borderRadius: 12,
          backgroundColor: value ? (knobColor ?? c.amber) : c.surface,
          transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, 20] }) }],
        }}
      />
    </Pressable>
  );
}
