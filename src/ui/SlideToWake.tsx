/** "Slide · I'm awake": a slide, not a tap, so an alarm isn't turned off half asleep. Screen readers can simply activate it. */
import { useState } from 'react';
import { Animated, PanResponder, View } from 'react-native';
import { Icon, Txt } from './components';
import { F, night } from './tokens';

const HEIGHT = 64;
const KNOB = 50;
const EDGE = 7;
/** Sliding this much of the way counts. */
const ENOUGH = 0.75;

export function SlideToWake({ label, onDone }: { label: string; onDone: () => void }) {
  const [width, setWidth] = useState(0);
  const [x] = useState(() => new Animated.Value(0));
  const track = Math.max(1, width - KNOB - EDGE * 2);
  const back = () => Animated.spring(x, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
  const pan = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderMove: (_, g) => x.setValue(Math.min(track, Math.max(0, g.dx))),
    onPanResponderRelease: (_, g) => {
      if (g.dx < track * ENOUGH) return back();
      Animated.timing(x, { toValue: track, duration: 90, useNativeDriver: true }).start(onDone);
    },
    onPanResponderTerminate: back,
    onPanResponderTerminationRequest: () => false,
  });
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={onDone}
      style={{ height: HEIGHT, borderRadius: HEIGHT / 2, backgroundColor: night.ink, justifyContent: 'center' }}
    >
      <Animated.View style={{ position: 'absolute', left: 0, right: 0, opacity: x.interpolate({ inputRange: [0, track], outputRange: [1, 0], extrapolate: 'clamp' }) }}>
        <Txt v="body" color={night.bg} center maxFontSizeMultiplier={1.3} style={{ fontFamily: F.bold, fontSize: 17 }}>
          Slide · {label}
        </Txt>
      </Animated.View>
      <Animated.View
        {...pan.panHandlers}
        hitSlop={14}
        style={{ position: 'absolute', left: EDGE, width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: night.amber, alignItems: 'center', justifyContent: 'center', transform: [{ translateX: x }] }}
      >
        <Icon name="moon" size={22} color={night.bg} />
      </Animated.View>
    </View>
  );
}
