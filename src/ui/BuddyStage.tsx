/**
 * The prayer screen's one visual: the Buddy speaker with three sound arcs
 * above it and a soft glow behind (from the Replit session mockup, see
 * docs/design-reference/session-screens). Motion per mode:
 *  - ready:     arcs breathe one after another, the speaker bobs
 *  - listening: arcs flow in towards the speaker, a slight lean, lavender glow
 *  - hinting:   arcs ripple outward, the speaker does a small hop (no glow)
 *  - resting:   the glow and the motion stop; the arcs settle, faint
 * Everything is still when Reduce Motion is on.
 */
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, View } from 'react-native';
import { hasSvg } from './optionalNative';

export type StageMode = 'preparing' | 'error' | 'ready' | 'listening' | 'hinting' | 'resting';

const APRICOT = '#FFB86B';
const LAVENDER = '#B7A9FF';

/** Outermost first, centred on (130, 150) in a 260×170 box, as in the design. */
const ARCS = [
  { d: 'M34.7 95 A110 110 0 0 1 225.3 95', grad: 'lav' },
  { d: 'M65 112.5 A75 75 0 0 1 195 112.5', grad: 'apr' },
  { d: 'M95.4 130 A40 40 0 0 1 164.6 130', grad: 'lav' },
] as const;

export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => alive && setReduce(v));
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

const ease = Easing.inOut(Easing.sin);
const t = (v: Animated.Value, toValue: number, duration: number, easing = ease) =>
  Animated.timing(v, { toValue, duration, easing, useNativeDriver: true });

function useArcs(mode: StageMode, reduce: boolean) {
  const [vals] = useState(() => ARCS.map(() => ({ o: new Animated.Value(0.4), s: new Animated.Value(1) })));
  useEffect(() => {
    const set = (o: number, s: number) =>
      vals.forEach((v) => {
        v.o.setValue(o);
        v.s.setValue(s);
      });
    if (mode === 'resting') {
      // Fold away gently, then stay still.
      const a = Animated.parallel(vals.flatMap((v) => [t(v.o, 0.12, 900), t(v.s, 0.9, 900)]));
      a.start();
      return () => a.stop();
    }
    if (reduce || mode === 'preparing' || mode === 'error') {
      set(mode === 'hinting' ? 0.9 : 0.45, 1);
      return;
    }
    let loops: Animated.CompositeAnimation[];
    if (mode === 'ready') {
      // Breathing one after another, from the smallest arc out: patient.
      loops = vals.map((v, i) => {
        v.s.setValue(1);
        v.o.setValue(0.18);
        return Animated.sequence([Animated.delay((2 - i) * 400), Animated.loop(Animated.sequence([t(v.o, 0.7, 1800), t(v.o, 0.18, 1800)]))]);
      });
    } else if (mode === 'listening') {
      // Sound flowing in towards the speaker.
      loops = vals.map((v, i) =>
        Animated.sequence([
          Animated.delay(i * 350),
          Animated.loop(
            Animated.sequence([
              Animated.parallel([t(v.o, 0, 1), t(v.s, 1.18, 1)]),
              Animated.parallel([t(v.o, 0.9, 960), t(v.s, 1, 960)]),
              Animated.parallel([t(v.o, 0, 1440), t(v.s, 0.82, 1440)]),
            ]),
          ),
        ]),
      );
    } else {
      // hinting: the speaker speaks, arcs ripple outward, brighter.
      loops = vals.map((v, i) =>
        Animated.sequence([
          Animated.delay((2 - i) * 220),
          Animated.loop(
            Animated.sequence([
              Animated.parallel([t(v.o, 0, 1), t(v.s, 0.8, 1)]),
              Animated.parallel([t(v.o, 1, 450, Easing.out(Easing.quad)), t(v.s, 0.95, 450, Easing.out(Easing.quad))]),
              Animated.parallel([t(v.o, 0, 1050, Easing.out(Easing.quad)), t(v.s, 1.22, 1050, Easing.out(Easing.quad))]),
            ]),
          ),
        ]),
      );
    }
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [mode, reduce, vals]);
  return vals;
}

function useSpeaker(mode: StageMode, reduce: boolean) {
  const [y] = useState(() => new Animated.Value(0));
  const [r] = useState(() => new Animated.Value(0));
  const [o] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const targetOpacity = mode === 'resting' ? 0.7 : mode === 'preparing' || mode === 'error' ? 0.85 : 1;
    const settle = Animated.parallel([t(o, targetOpacity, 800), t(y, mode === 'resting' ? 4 : 0, 800), t(r, mode === 'resting' ? 5 : 0, 800)]);
    if (reduce || mode === 'resting' || mode === 'preparing' || mode === 'error') {
      settle.start();
      return () => settle.stop();
    }
    o.setValue(1);
    let loop: Animated.CompositeAnimation;
    if (mode === 'ready') {
      loop = Animated.loop(Animated.sequence([Animated.parallel([t(y, -6, 2250), t(r, -2, 2250)]), Animated.parallel([t(y, 0, 2250), t(r, 0, 2250)])]));
    } else if (mode === 'listening') {
      loop = Animated.loop(Animated.sequence([Animated.parallel([t(r, -5, 2000), t(y, -2, 2000)]), Animated.parallel([t(r, -3, 2000), t(y, 0, 2000)])]));
    } else {
      // hinting: a small hop, then a rest, every 1.5 s.
      const bounce = Easing.bezier(0.3, 1.5, 0.5, 1);
      loop = Animated.loop(
        Animated.sequence([
          Animated.parallel([t(y, -12, 270, bounce), t(r, -6, 270, bounce)]),
          Animated.parallel([t(y, 0, 270, bounce), t(r, -2, 270, bounce)]),
          Animated.delay(960),
        ]),
      );
    }
    loop.start();
    return () => loop.stop();
  }, [mode, reduce, y, r, o]);
  return { y, r, o };
}

function useGlow(mode: StageMode, reduce: boolean) {
  const [o] = useState(() => new Animated.Value(0));
  const [s] = useState(() => new Animated.Value(1));
  useEffect(() => {
    // No glow while a hint plays or while resting.
    const target = mode === 'ready' ? 0.16 : mode === 'listening' ? 0.22 : mode === 'preparing' ? 0.08 : 0;
    const fade = t(o, target, 1200);
    fade.start();
    if (reduce || target === 0) {
      s.setValue(1);
      return () => fade.stop();
    }
    const period = mode === 'ready' ? 2500 : 2000;
    const breathe = Animated.loop(Animated.sequence([t(s, 1.08, period), t(s, 0.92, period)]));
    breathe.start();
    return () => {
      fade.stop();
      breathe.stop();
    };
  }, [mode, reduce, o, s]);
  return { o, s };
}

export function BuddyStage({ mode }: { mode: StageMode }) {
  const reduce = useReduceMotion();
  const arcs = useArcs(mode, reduce);
  const speaker = useSpeaker(mode, reduce);
  const glow = useGlow(mode, reduce);
  const svg = hasSvg();
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- only when the native module exists
  const S = svg ? (require('react-native-svg') as typeof import('react-native-svg')) : null;
  const glowColor = mode === 'ready' ? APRICOT : LAVENDER;

  return (
    <View style={{ width: 260, height: 320, alignItems: 'center', justifyContent: 'flex-end' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {S && (
        <Animated.View
          pointerEvents="none"
          style={{ position: 'absolute', width: 380, height: 380, left: -60, top: -20, opacity: glow.o, transform: [{ scale: glow.s }] }}
        >
          <S.default width={380} height={380}>
            <S.Defs>
              <S.RadialGradient id="glow" cx="50%" cy="50%" r="50%">
                <S.Stop offset="0" stopColor={glowColor} stopOpacity={1} />
                <S.Stop offset="0.55" stopColor={glowColor} stopOpacity={0.35} />
                <S.Stop offset="1" stopColor={glowColor} stopOpacity={0} />
              </S.RadialGradient>
            </S.Defs>
            <S.Circle cx={190} cy={190} r={190} fill="url(#glow)" />
          </S.default>
        </Animated.View>
      )}

      {S &&
        ARCS.map((a, i) => (
          <Animated.View
            key={i}
            pointerEvents="none"
            style={{ position: 'absolute', left: 0, top: 0, width: 260, height: 170, opacity: arcs[i].o, transform: [{ scale: arcs[i].s }], transformOrigin: '50% 100%' }}
          >
            <S.default width={260} height={170} viewBox="0 0 260 170">
              <S.Defs>
                <S.LinearGradient id={`lav${i}`} x1="0" y1="0" x2="1" y2="0">
                  <S.Stop offset="0" stopColor="#B7A9FF" />
                  <S.Stop offset="0.75" stopColor="#C9B6F2" />
                  <S.Stop offset="1" stopColor="#FFB86B" />
                </S.LinearGradient>
                <S.LinearGradient id={`apr${i}`} x1="0" y1="0" x2="1" y2="0">
                  <S.Stop offset="0" stopColor="#FFB86B" />
                  <S.Stop offset="1" stopColor="#FF7A4D" />
                </S.LinearGradient>
              </S.Defs>
              <S.Path d={a.d} fill="none" stroke={`url(#${a.grad}${i})`} strokeWidth={9} strokeLinecap="round" />
            </S.default>
          </Animated.View>
        ))}

      <Animated.View
        style={{
          opacity: speaker.o,
          transformOrigin: '50% 92%',
          transform: [{ translateY: speaker.y }, { rotate: speaker.r.interpolate({ inputRange: [-10, 10], outputRange: ['-10deg', '10deg'] }) }],
        }}
      >
        <Image source={require('../../assets/images/buddy-speaker.png')} style={{ width: 150, height: 150 * (188 / 165) }} accessibilityIgnoresInvertColors />
      </Animated.View>
    </View>
  );
}
