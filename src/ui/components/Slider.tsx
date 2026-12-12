import { useState } from 'react';
import { View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { usePalette } from '../useTheme';

const KNOB = 24;

/**
 * The design's slider: a 6 pt track, ink fill, 24 pt amber knob.
 * Accessible as an adjustable control (swipe up/down with VoiceOver/TalkBack).
 */
export function Slider({
  value,
  onChange,
  min = 0,
  max = 1,
  step = 0.05,
  accessibilityLabel,
  formatValue = (v) => `${Math.round(((v - min) / (max - min)) * 100)}%`,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  accessibilityLabel: string;
  formatValue?: (v: number) => string;
}) {
  const c = usePalette();
  const [width, setWidth] = useState(0);

  const snap = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step));
  // Touches arrive relative to the padded container; the track starts KNOB/2 in.
  const fromX = (x: number) => {
    const w = Math.max(1, width);
    return snap(min + (Math.min(Math.max(x - KNOB / 2, 0), w) / w) * (max - min));
  };
  const onTouch = (e: GestureResponderEvent) => onChange(fromX(e.nativeEvent.locationX));

  const frac = (value - min) / (max - min);
  const onLayout = (e: LayoutChangeEvent) => {
    // The knob's centre travels the track; keep half a knob of room at each end.
    setWidth(Math.max(0, e.nativeEvent.layout.width - KNOB));
  };

  return (
    <View
      onLayout={onLayout}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={onTouch}
      onResponderMove={onTouch}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ text: formatValue(value) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onChange(snap(value + (e.nativeEvent.actionName === 'increment' ? step : -step)))}
      hitSlop={{ top: 14, bottom: 14 }}
      style={{ flex: 1, height: 28, justifyContent: 'center', paddingHorizontal: KNOB / 2 }}
    >
      <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: c.track }}>
        <View style={{ width: frac * width, height: 6, borderRadius: 3, backgroundColor: c.ink }} />
      </View>
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: frac * width, width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: c.amber }}
      />
    </View>
  );
}
