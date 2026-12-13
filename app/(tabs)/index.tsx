/**
 * Prayer tab (Night arc design, 11 Dec): how much of the night is left before
 * Fajr, on an arc from Maghrib to Fajr with the moon at "now" and the alarm
 * on it when it's set; one line about the night; Any surah or Choose one; and
 * Begin prayer as a soft amber tint (no solid yellow).
 */
import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { useAlarm } from '../../src/alarm/store';
import { useModelDownload } from '../../src/asr/modelDownload';
import { ramadanNight, askEid } from '../../src/journey/ramadan';
import { useFirstFastQuestion, useJourney, useTonightNumber } from '../../src/journey/store';
import { prefetchNextSurahs } from '../../src/data/prefetch';
import { surahInfo, SURAHS } from '../../src/data/surahs';
import { isSurahReady } from '../../src/data/usePrepareSurah';
import { alarmInNight, clock, nightOf, nightProgress, untilLabel } from '../../src/prayer/fajr';
import { useMinute, usePlace } from '../../src/prayer/place';
import { continuePoint, useSessions } from '../../src/store/sessions';
import { useSettings } from '../../src/store/settings';
import { ANY_SURAH, useTonight } from '../../src/store/tonight';
import { AppHeader, Icon, Screen, TintButton, Txt } from '../../src/ui/components';
import { arcHeight, NightArc } from '../../src/ui/NightArc';
import { PrepareSheet } from '../../src/ui/PrepareSheet';
import { F, R } from '../../src/ui/tokens';
import { usePalette } from '../../src/ui/useTheme';

const ayahCountOf = (n: number) => SURAHS.find((x) => x.number === n)?.ayahs ?? 0;
const PAD = 24;

export default function Prayer() {
  const c = usePalette();
  const { width } = useWindowDimensions();
  const onboarded = useSettings((x) => x.onboarded);
  const reciter = useSettings((x) => x.reciter);
  const sessions = useSessions((x) => x.sessions);
  const tonight = useTonight();
  const [preparing, setPreparing] = useState(false);
  const model = useModelDownload();
  // Until the one-time download is in, the button says how far it is (a tap opens the details).
  const beginLabel =
    !model.agreed || model.phase === 'ready' || model.phase === 'idle'
      ? 'Begin prayer'
      : model.phase === 'needsWifi'
        ? 'Waiting for Wi-Fi'
        : model.phase === 'offline'
          ? 'Waiting for internet'
          : `Getting ready ${Math.floor(model.progress * 100)}%`;
  const gettingReady = beginLabel !== 'Begin prayer';

  // Tonight's pick; before any pick, where the user stopped last time, else any surah.
  const cont = continuePoint(sessions, ayahCountOf);
  const surah = tonight.surah ?? cont?.surah ?? ANY_SURAH;
  const any = surah === ANY_SURAH;
  const info = any ? null : surahInfo(surah);
  const ayahCount = info?.ayahs ?? 0;
  const ayah = Math.min(ayahCount, Math.max(1, tonight.surah ? tonight.ayah : (cont?.ayah ?? 1)));

  // Quietly get the next surahs' hint audio too, once tonight's surah is on the phone,
  // so moving on past it works offline at night.
  useEffect(() => {
    if (!onboarded || !info || !isSurahReady(reciter, surah, info.ayahs)) return;
    let cancelled = false;
    void prefetchNextSurahs(reciter, surah, () => cancelled);
    return () => {
      cancelled = true;
    };
  }, [onboarded, reciter, surah, info]);

  const startPrayer = useCallback(() => {
    setPreparing(false);
    router.push({ pathname: '/prayer', params: { surah, ayah: any ? 1 : ayah } });
  }, [surah, ayah, any]);

  // The evening before Ramadan: ask when the first fast is (once; Journey keeps the question too).
  const firstFast = useFirstFastQuestion() !== null;
  useEffect(() => {
    if (onboarded && firstFast) router.push('/ramadan');
  }, [onboarded, firstFast]);

  if (!onboarded) return <Redirect href="/welcome" />;

  const begin = () => (isSurahReady(reciter, surah, ayahCount) ? startPrayer() : setPreparing(true));

  return (
    <Screen edges={['top']}>
      <AppHeader
        right={
          <Pressable
            onPress={() => router.push('/settings')}
            accessibilityRole="button"
            accessibilityLabel="Settings"
            hitSlop={8}
            style={({ pressed }) => ({ width: 44, height: 44, marginRight: -10, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
          >
            <Icon name="sliders" size={21} color={c.ink} />
          </Pressable>
        }
      />

      <Night width={width - PAD * 2} />

      <View style={{ marginTop: 30, alignItems: 'center' }}>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', padding: 4, borderRadius: R.pill, backgroundColor: c.chip }}>
          <Segment label="Any surah" on={any} onPress={() => useTonight.getState().chooseAny()} hint="The app finds the surah as you recite" />
          <Segment label={info?.name ?? 'Choose one'} on={!any} onPress={() => router.push('/surah')} hint="Choose a surah and the ayah to start from" />
        </View>
        {/* Where to start is picked together with the surah, in the picker. */}
        {info && (
          <Txt v="small" color={c.muted} style={{ marginTop: 12, fontFamily: F.medium, fontSize: 13 }}>
            From ayah {ayah} of {ayahCount}
          </Txt>
        )}
      </View>

      <View style={{ flex: 1 }} />

      {/* No solid yellow: an amber wash with an amber edge and amber text, so it still reads as the button. */}
      <TintButton
        height={60}
        icon={gettingReady ? undefined : 'play'}
        label={beginLabel}
        onPress={begin}
        accessibilityLabel={gettingReady ? beginLabel : any ? 'Begin prayer: any surah' : `Begin prayer: ${info?.name} from ayah ${ayah}`}
        style={{ marginBottom: 18, borderWidth: 1, borderColor: c.scheme === 'dark' ? 'rgba(255,184,107,0.28)' : 'rgba(176,104,26,0.25)' }}
      />

      {preparing && <PrepareSheet surah={surah} ayahs={ayahCount} onClose={() => setPreparing(false)} onReady={startPrayer} />}
    </Screen>
  );
}

/** The arc, the time left until Fajr, and one line about the night (or the alarm). */
function Night({ width }: { width: number }) {
  const c = usePalette();
  const place = usePlace();
  const now = useMinute();
  const alarm = useAlarm();
  const ramadan = ramadanNight(useTonightNumber(), useJourney((x) => x.ramadans));
  if (!place) {
    return (
      <Txt v="body" color={c.muted} center style={{ marginTop: 60, fontFamily: F.regular, fontSize: 15 }}>
        A quiet moment before Fajr
      </Txt>
    );
  }
  const night = nightOf(place, now);
  const progress = nightProgress(night, now);
  const ring = alarm.enabled && alarm.hour !== null && alarm.minute !== null ? alarmInNight(night, alarm.hour, alarm.minute) : null;
  const left = untilLabel(night.fajr.getTime() - now.getTime());

  let line: string;
  if (ramadan && !askEid(ramadan)) line = `Night ${ramadan.n} of Ramadan`;
  else if (now < night.maghrib) line = `The night begins at Maghrib · ${clock(night.maghrib)}.`;
  else if (now >= night.lastThird) line = 'The last third of the night has begun.';
  else if (ring && ring > now) line = `Your alarm is set for ${clock(ring)}.`;
  else line = `The last third begins at ${clock(night.lastThird)}.`;

  const h = arcHeight(width);
  return (
    <View style={{ marginTop: 26 }}>
      <View style={{ height: h }} accessible accessibilityLabel={`${left} until Fajr at ${clock(night.fajr)}. ${line}`}>
        <NightArc width={width} progress={progress} alarm={ring ? nightProgress(night, ring) : null} />
        <View style={{ position: 'absolute', left: 0, right: 0, top: h * 0.42, alignItems: 'center' }}>
          <Txt v="hero" style={{ fontFamily: F.extrabold, fontSize: 44, lineHeight: 50, letterSpacing: -1.6 }}>
            {left}
          </Txt>
          <Txt v="small" color={c.muted} style={{ marginTop: 2, fontFamily: F.medium, fontSize: 13.5 }}>
            until Fajr · {clock(night.fajr)}
          </Txt>
        </View>
      </View>
      <Txt v="body" color={c.text2} center style={{ marginTop: 26, fontFamily: F.semibold, fontSize: 15 }} accessible={false}>
        {line}
      </Txt>
    </View>
  );
}

function Segment({ label, on, onPress, hint }: { label: string; on: boolean; onPress: () => void; hint: string }) {
  const c = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      accessibilityHint={hint}
      style={{ minWidth: 100, maxWidth: 170, height: 40, paddingHorizontal: 18, borderRadius: R.pill, backgroundColor: on ? c.ink : 'transparent', alignItems: 'center', justifyContent: 'center' }}
    >
      <Txt v="label" numberOfLines={1} color={on ? c.onInk : c.text2} style={{ fontFamily: F.semibold, fontSize: 14 }}>
        {label}
      </Txt>
    </Pressable>
  );
}
