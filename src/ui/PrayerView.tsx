/**
 * What the prayer screen draws (2026 session redesign, agreed 10 Dec):
 * one calm screen, three looks, same layout throughout.
 *  - Start:     "Allahu Akbar". Waits for the opening takbir.
 *  - Listening: the surah name. Covers recitation, Al-Fatiha, the silence
 *               before a hint and "not sure": all of that runs in the
 *               background with no change on screen.
 *  - Resting:   after a takbir (ruku, sujud). The glow and motion stop; the
 *               line becomes اللَّهُ أَكْبَرُ.
 * A hint is the listening look with the speaker hopping, arcs rippling out
 * and a small "Ayah N" (no glow, no Arabic text of the ayah).
 * Tap the speaker, then tap again, to end.
 *
 * Pure presentation: app/prayer.tsx runs the session; app/prayer-preview.tsx
 * feeds it sample states.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, BackHandler, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { surahInfo } from '../data/surahs';
import type { ControllerStatus } from '../engine/PrayerController';
import { BuddyStage, type StageMode } from './BuddyStage';
import { Txt } from './components';
import { hasSvg } from './optionalNative';
import { F, night } from './tokens';

const STAR = '#F4EFFF';
const STAR3 = '#8C86A8';
/** How long "Tap again to end" waits for the second tap. */
const CONFIRM_MS = 3000;

export function modeOf(status: ControllerStatus | null, error: string | null): StageMode {
  if (error) return 'error';
  if (!status || status.state === 'IDLE') return 'preparing';
  switch (status.state) {
    case 'GET_READY':
      return 'ready';
    case 'HINTING':
      return 'hinting';
    case 'PAUSED':
      return 'resting';
    default:
      // LISTENING and FATIHA, countdown and unsure included: one look.
      return 'listening';
  }
}

export type PrayerViewProps = {
  status: ControllerStatus | null;
  error: string | null;
  surah: number;
  /** Tap the speaker twice (once on the error screen) to end. */
  onEnd: () => void;
};

export function PrayerView({ status, error, surah, onEnd }: PrayerViewProps) {
  // The surah being recited now (the user may have moved on past the chosen one).
  // Unknown until the app hears it, when the user chose "any surah".
  const now = status?.surah ?? surah;
  const info = now > 0 ? surahInfo(now) : null;
  const mode = modeOf(status, error);
  // "Tap again" lives in a ref with a deadline: the JS thread can be busy with
  // recognition, so two taps may be handled back to back before a re-render.
  const [armed, setArmed] = useState(false);
  const armedUntil = useRef(0);
  const disarm = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (disarm.current) clearTimeout(disarm.current);
  }, []);

  const tapSpeaker = () => {
    const now = Date.now();
    if (mode === 'error' || now < armedUntil.current) {
      armedUntil.current = 0;
      return onEnd();
    }
    armedUntil.current = now + CONFIRM_MS;
    setArmed(true);
    if (disarm.current) clearTimeout(disarm.current);
    disarm.current = setTimeout(() => setArmed(false), CONFIRM_MS);
  };

  // Android's Back button does what the speaker does (tap twice to end), so a
  // prayer always ends properly and is saved.
  const onBack = useRef(tapSpeaker);
  useEffect(() => {
    onBack.current = tapSpeaker;
  });
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  let line: { text: string; arabic?: boolean } | null = null;
  let meta: string | null = null;
  switch (mode) {
    case 'preparing':
      meta = 'Getting ready';
      break;
    case 'error':
      line = { text: 'Couldn’t start' };
      meta = error;
      break;
    case 'ready':
      line = { text: 'Allahu Akbar' };
      break;
    case 'resting':
      line = { text: 'اللَّهُ أَكْبَرُ', arabic: true };
      break;
    case 'hinting':
      meta = `Ayah ${status?.hintingAyah ?? status?.ayah ?? ''}`;
      break;
    default:
      meta = info?.name ?? null;
  }

  const footer = mode === 'error' ? 'tap the speaker to go back' : armed ? 'tap again to end' : 'tap the speaker to end';
  const a11y =
    mode === 'error'
      ? `Couldn't start. ${error ?? ''}`
      : mode === 'ready'
        ? 'Say Allahu Akbar to begin'
        : mode === 'resting'
          ? 'Resting. Allahu Akbar'
          : mode === 'hinting'
            ? meta ?? ''
            : mode === 'preparing'
              ? 'Getting ready'
              : `Listening${info ? `. ${info.name}` : ''}`;

  return (
    <View style={{ flex: 1, backgroundColor: night.bg }}>
      <Backdrop />
      <SafeAreaView style={{ flex: 1, alignItems: 'center' }}>
        <View style={{ flex: 1 }} />
        <Pressable
          onPress={tapSpeaker}
          accessibilityRole="button"
          accessibilityLabel={armed ? 'Tap again to end the prayer' : 'End the prayer'}
          accessibilityHint={mode === 'error' ? 'Goes back' : 'Tap twice to end'}
          hitSlop={20}
        >
          <BuddyStage mode={mode} />
        </Pressable>

        <View style={{ marginTop: 56, height: 96, alignItems: 'center', paddingHorizontal: 28 }} accessible accessibilityLabel={a11y} accessibilityLiveRegion="polite">
          <FadeIn key={`${mode}:${line?.text ?? ''}:${meta ?? ''}`}>
            {line &&
              (line.arabic ? (
                <Txt v="arabic" color={STAR} center style={{ fontFamily: F.arabic, fontSize: 34, lineHeight: 54 }}>
                  {line.text}
                </Txt>
              ) : (
                <Txt v="title" color={STAR} center numberOfLines={1} style={{ fontFamily: F.medium, fontSize: 22, lineHeight: 30, letterSpacing: -0.2 }}>
                  {line.text}
                </Txt>
              ))}
            {meta ? (
              <Txt
                v="small"
                color={STAR3}
                center
                numberOfLines={mode === 'error' ? 3 : 1}
                style={{
                  marginTop: line ? 10 : 0,
                  fontFamily: F.regular,
                  fontSize: 11,
                  lineHeight: 16,
                  letterSpacing: mode === 'error' ? 0 : 1.8,
                  textTransform: mode === 'error' ? 'none' : 'uppercase',
                }}
              >
                {meta}
              </Txt>
            ) : null}
          </FadeIn>
        </View>

        <View style={{ flex: 1 }} />
        <Txt v="small" color={STAR3} center style={{ marginBottom: 28, fontFamily: F.regular, fontSize: 12, letterSpacing: 0.5, opacity: armed ? 1 : 0.7 }} accessibilityLiveRegion="polite">
          {footer}
        </Txt>
      </SafeAreaView>
    </View>
  );
}

/** The design's night sky: slightly lighter towards the middle. */
function Backdrop() {
  if (!hasSvg()) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- only when the native module exists
  const S = require('react-native-svg') as typeof import('react-native-svg');
  return (
    <S.default style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }} width="100%" height="100%">
      <S.Defs>
        <S.RadialGradient id="sky" cx="50%" cy="42%" rx="60%" ry="35%">
          <S.Stop offset="0" stopColor="#221D40" />
          <S.Stop offset="1" stopColor={night.bg} />
        </S.RadialGradient>
      </S.Defs>
      <S.Rect x={0} y={0} width="100%" height="100%" fill="url(#sky)" />
    </S.default>
  );
}

/** Text under the speaker fades up gently whenever it changes. */
function FadeIn({ children }: { children: ReactNode }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 700, useNativeDriver: true }).start();
  }, [v]);
  return (
    <Animated.View style={{ alignItems: 'center', opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}
