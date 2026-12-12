/**
 * The full-screen tahajjud alarm (2026 redesign, "Tahajjud alarm — full
 * screen"), then the wudu moment. Always dark.
 *
 * Opened by the native alarm (Android: over the lock screen; iOS: after
 * "I'm awake" in AlarmKit), or from "Preview alarm" on the Alarm tab.
 * Only real numbers are shown: who is praying comes from Together, and the
 * design's invented lines ("A sister in Istanbul…") are left out.
 */
import { useKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { completeRinging, snoozeRinging } from '../src/alarm/schedule';
import { useAlarm, WAKE_AYAH } from '../src/alarm/store';
import { ayahAudioFile, cacheAyahAudio } from '../src/data/AudioCache';
import { surahInfo } from '../src/data/surahs';
import { isSurahReady } from '../src/data/usePrepareSurah';
import { configurePrayerAudioMode } from '../src/audio/HintPlayer';
import { minutesBeforeFajr } from '../src/prayer/fajr';
import { useMinute, usePlace } from '../src/prayer/place';
import { useSettings } from '../src/store/settings';
import { ANY_SURAH, useTonight } from '../src/store/tonight';
import { fetchPrayingNow, groupDigits, type CountryNow } from '../src/together/api';
import { ArrowButton, Txt } from '../src/ui/components';
import { hasSvg } from '../src/ui/optionalNative';
import { F, night } from '../src/ui/tokens';
import { PaletteOverride } from '../src/ui/useTheme';

const c = night;

export default function AlarmRing() {
  return (
    <PaletteOverride value={night}>
      <Ring />
    </PaletteOverride>
  );
}

function Ring() {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ preview?: string; alarmId?: string }>();
  const preview = params.preview === '1';
  const alarmId = params.alarmId ?? useAlarm.getState().nativeId;
  const { prayingNow, wudu, recitation } = useAlarm();
  const reciter = useSettings((x) => x.reciter);
  const place = usePlace();
  const now = useMinute();
  const [step, setStep] = useState<'ring' | 'wudu'>('ring');
  const [countries, setCountries] = useState<CountryNow[] | null>(null);
  const player = useRef<AudioPlayer | null>(null);

  const stopAudio = () => {
    try {
      player.current?.pause();
      player.current?.remove();
    } catch {
      // already released
    }
    player.current = null;
  };

  // Who else is up: real numbers only, and nothing at all if offline.
  useEffect(() => {
    if (!prayingNow) return;
    let live = true;
    fetchPrayingNow().then(
      (x) => live && setCountries(x),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [prayingNow]);

  // The recitation. On Android the alarm itself is already looping it; on iOS
  // AlarmKit stops when the app opens, and a preview has no native alarm, so
  // the app plays it here.
  useEffect(() => {
    if (!recitation || (!preview && Platform.OS === 'android')) return;
    let cancelled = false;
    void (async () => {
      await configurePrayerAudioMode().catch(() => {});
      const file = ayahAudioFile(reciter, WAKE_AYAH.surah, WAKE_AYAH.ayah).exists
        ? ayahAudioFile(reciter, WAKE_AYAH.surah, WAKE_AYAH.ayah)
        : await cacheAyahAudio(reciter, WAKE_AYAH.surah, WAKE_AYAH.ayah);
      if (cancelled || !file) return;
      const p = createAudioPlayer({ uri: file.uri });
      p.loop = true;
      p.volume = 0.8;
      p.play();
      player.current = p;
    })();
    return () => {
      cancelled = true;
      try {
        player.current?.pause();
        player.current?.remove();
      } catch {
        // already released
      }
      player.current = null;
    };
  }, [recitation, preview, reciter]);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

  // The screen answers at once; stopping the alarm finishes behind it.
  const awake = () => {
    stopAudio();
    if (!preview) void completeRinging(alarmId);
    if (wudu) setStep('wudu');
    else if (preview) leave();
    else router.replace('/');
  };

  const later = () => {
    stopAudio();
    if (!preview) void snoozeRinging(alarmId);
    if (preview) leave();
    else router.replace('/');
  };

  const begin = () => {
    const t = useTonight.getState();
    const surah = t.surah ?? 67;
    const ayahs = surah === ANY_SURAH ? 0 : surahInfo(surah).ayahs;
    if (preview) return leave();
    if (isSurahReady(reciter, surah, ayahs)) router.replace({ pathname: '/prayer', params: { surah, ayah: t.surah ? t.ayah : 1 } });
    else router.replace('/');
  };

  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  const before = place ? minutesBeforeFajr(place, now.getHours(), now.getMinutes(), new Date(now.getTime() - 60000)) : null;
  const total = (countries ?? []).reduce((n, x) => n + x.praying, 0);

  if (step === 'wudu') {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top, paddingBottom: insets.bottom + 16, paddingHorizontal: 26 }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Txt v="arabic" center style={{ fontFamily: F.arabic, fontSize: 40, lineHeight: 66 }} accessibilityLanguage="ar">
            بِسْمِ ٱللَّٰهِ
          </Txt>
          <Txt v="body" center style={{ marginTop: 16, fontFamily: F.medium, fontSize: 18 }}>
            May Allah accept your night.
          </Txt>
          <Txt v="body" color={c.text2} center style={{ marginTop: 10, fontFamily: F.regular, fontSize: 15, lineHeight: 23 }}>
            Make wudu, take your time. Your companion will be listening when you stand.
          </Txt>
        </View>
        <ArrowButton tone="light" label={preview ? 'Close preview' : 'Begin prayer'} height={60} onPress={begin} />
        {!preview && (
          <Pressable onPress={() => router.replace('/')} accessibilityRole="button" style={{ height: 44, marginTop: 6, alignItems: 'center', justifyContent: 'center' }}>
            <Txt v="body" color={c.text2} style={{ fontFamily: F.regular, fontSize: 15 }}>
              Not yet
            </Txt>
          </Pressable>
        )}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 30, paddingBottom: insets.bottom + 16, paddingHorizontal: 26 }}>
      <Txt v="eyebrow" color={c.text2} center style={{ fontSize: 12, letterSpacing: 0.8 }}>
        Qiyam al-Layl{before !== null && before > 0 ? ` · ${before} min before Fajr` : ''}
      </Txt>
      <Txt v="title" center accessibilityLabel={`${h}:${m}`} style={{ marginTop: 10, fontFamily: F.regular, fontSize: 92, lineHeight: 100, letterSpacing: -4.6 }}>
        {h}
        <Txt v="title" color={c.amber} style={{ fontFamily: F.regular, fontSize: 92, lineHeight: 100 }}>
          :
        </Txt>
        {m}
      </Txt>
      <Txt v="body" color={c.text2} center style={{ marginTop: 8, fontFamily: F.regular, fontSize: 15 }}>
        The night is still. Rise gently.
      </Txt>

      <View style={{ flex: 1, justifyContent: 'center' }}>
        {prayingNow && (
          <View accessible accessibilityLabel={total > 0 ? `${groupDigits(total)} people are standing in prayer right now` : 'Others are rising tonight too'}>
            <NightArc />
            {total > 0 ? (
              <>
                <Txt v="title" center style={{ marginTop: 8, fontFamily: F.mono, fontSize: 30, lineHeight: 40, letterSpacing: -0.6 }}>
                  {groupDigits(total)}
                </Txt>
                <Txt v="body" color={c.text2} center style={{ fontFamily: F.regular, fontSize: 15 }}>
                  {total === 1 ? 'is standing in prayer right now' : 'are standing in prayer right now'}
                </Txt>
                <Txt v="small" center style={{ marginTop: 12, color: 'rgba(185,178,214,0.75)', fontFamily: F.regular, fontSize: 11, letterSpacing: 0.9, textTransform: 'uppercase' }}>
                  {(countries ?? [])
                    .slice(0, 6)
                    .map((x) => x.name)
                    .join('   ')}
                </Txt>
              </>
            ) : (
              <Txt v="body" color={c.text2} center style={{ marginTop: 10, fontFamily: F.regular, fontSize: 15 }}>
                Across the world, others are rising too.
              </Txt>
            )}
          </View>
        )}
      </View>

      <ArrowButton tone="light" icon="moon" label="I’m awake" height={64} onPress={awake} />
      <Pressable onPress={later} accessibilityRole="button" style={{ height: 48, marginTop: 6, alignItems: 'center', justifyContent: 'center' }}>
        <Txt v="body" color={c.text2} style={{ fontFamily: F.regular, fontSize: 15 }}>
          {preview ? 'Close preview' : '5 more minutes'}
        </Txt>
      </Pressable>
    </View>
  );
}

/** A soft arc of lights above the count: plain filled dots, no rings or pulsing. */
function NightArc() {
  if (!hasSvg()) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- only when the native module exists
  const { default: Svg, Path, Circle } = require('react-native-svg') as typeof import('react-native-svg');
  const dots = [
    { x: 30, y: 92, r: 3, a: 0.9 },
    { x: 80, y: 52, r: 2.2, a: 0.6 },
    { x: 125, y: 30, r: 3.4, a: 1 },
    { x: 170, y: 46, r: 2, a: 0.5 },
    { x: 214, y: 28, r: 3, a: 0.9 },
    { x: 262, y: 56, r: 2.4, a: 0.7 },
    { x: 306, y: 94, r: 2.8, a: 0.8 },
  ];
  return (
    <Svg width="100%" height={110} viewBox="0 0 336 110" preserveAspectRatio="xMidYMid meet">
      <Path d="M8 108 Q168 -20 328 108" stroke="rgba(255,184,107,0.16)" strokeWidth={1.5} fill="none" />
      {dots.map((d, i) => (
        <Circle key={i} cx={d.x} cy={d.y} r={d.r} fill={i % 2 ? '#F4EFFF' : c.amber} opacity={d.a} />
      ))}
    </Svg>
  );
}
