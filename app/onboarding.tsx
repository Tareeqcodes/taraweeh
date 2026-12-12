/**
 * Onboarding 2–4 (2026 redesign, with the agreed edits):
 *  2. "When a verse slips your mind": how hints work; Continue asks for the microphone.
 *  3. "Make room for the night": the gentle wake-up and "Show Together when I
 *     wake", combined on one screen.
 *  4. Bismillah, then Home.
 * The wording matches the engine (the ayah you need, up to 3 in a row), not the
 * design's original "just once".
 */
import { requestRecordingPermissionsAsync } from 'expo-audio';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Image, Linking, Pressable, ScrollView, View } from 'react-native';
import { applyAlarm } from '../src/alarm/schedule';
import { useAlarm } from '../src/alarm/store';
import { alarmBeforeFajr } from '../src/prayer/fajr';
import { refreshPlace } from '../src/prayer/place';
import { useSettings } from '../src/store/settings';
import { AppHeader, ArrowButton, Icon, ListRow, Screen, Toggle, Txt, type IconName } from '../src/ui/components';
import { F } from '../src/ui/tokens';
import { usePalette } from '../src/ui/useTheme';

type Step = 'hints' | 'night' | 'bismillah';

/** The suggested wake-up, before the user picks their own on the Alarm tab. */
const DEFAULT_MINUTES_BEFORE_FAJR = 60;

export default function Onboarding() {
  const c = usePalette();
  const [step, setStep] = useState<Step>('hints');
  const [micDenied, setMicDenied] = useState(false);
  const [wake, setWake] = useState(true);
  const [together, setTogether] = useState(true);
  const [busy, setBusy] = useState(false);

  const back = () => {
    if (step === 'night') return setStep('hints');
    if (step === 'bismillah') return setStep('night');
    if (router.canGoBack()) router.back();
  };

  const continueFromHints = async () => {
    // Asked once; if refused, a second tap carries on (Settings can grant it later).
    if (!micDenied) {
      const r = await requestRecordingPermissionsAsync();
      if (!r.granted) return setMicDenied(true);
    }
    setStep('night');
  };

  const continueFromNight = async () => {
    setBusy(true);
    try {
      useAlarm.getState().set({ prayingNow: together });
      if (wake) {
        const place = await refreshPlace({ ask: true });
        const t = place ? alarmBeforeFajr(place, DEFAULT_MINUTES_BEFORE_FAJR) : { hour: 3, minute: 30 };
        useAlarm.getState().set({ enabled: true, hour: t.hour, minute: t.minute });
        await applyAlarm({ ask: true });
      }
    } finally {
      setBusy(false);
      setStep('bismillah');
    }
  };

  const finish = () => {
    useSettings.getState().set({ onboarded: true });
    // Leave no onboarding screens behind Home.
    if (router.canDismiss()) router.dismissAll();
    router.replace('/');
  };

  return (
    <Screen>
      <AppHeader
        right={
          <Pressable
            onPress={back}
            accessibilityRole="button"
            accessibilityLabel="Back"
            hitSlop={8}
            style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: c.divider, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="chevronLeft" size={16} color={c.ink} />
          </Pressable>
        }
      />

      {step === 'hints' && (
        <>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 16 }}>
            <Heading eyebrow="Space for your recitation" line1="When a verse" line2="slips your mind." />
            <Txt v="body" color={c.text2} style={{ marginTop: 14, fontFamily: F.regular, fontSize: 15.5, lineHeight: 24 }}>
              A gentle ayah prompt, so you can return to your recitation without touching your phone.
            </Txt>

            <View style={{ marginTop: 24, height: 135, borderRadius: 28, backgroundColor: c.chip, alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
                <Image source={require('../assets/icon.png')} style={{ width: 44, height: 44, borderRadius: 22 }} accessibilityIgnoresInvertColors />
              </View>
              <Txt v="small" color={c.muted} style={{ fontFamily: F.regular, fontSize: 11 }}>
                A little help, only when you need it
              </Txt>
            </View>

            <View style={{ marginTop: 12 }}>
              <Point icon="mic" title="Recite at your own pace" line="A forgotten ayah? After your chosen pause, hear the ayah you need." />
              <Point icon="moonOutline" title="Silence comes first" line="No hints during Al-Fatiha or takbir. If Buddy is unsure, it stays silent." />
            </View>

            {micDenied && (
              <View style={{ marginTop: 16 }} accessibilityLiveRegion="polite">
                <Txt v="small" color={c.text2} style={{ fontFamily: F.regular }}>
                  Tahajjud Buddy needs the microphone to follow your recitation. Nothing is recorded or sent anywhere.
                </Txt>
                <Pressable onPress={() => void Linking.openSettings()} accessibilityRole="link" hitSlop={8} style={{ marginTop: 6 }}>
                  <Txt v="small" style={{ fontFamily: F.semibold }}>
                    Allow it in Settings
                  </Txt>
                </Pressable>
              </View>
            )}
          </ScrollView>
          <Footer>
            <ArrowButton label="Continue" height={60} onPress={continueFromHints} />
          </Footer>
        </>
      )}

      {step === 'night' && (
        <>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 16 }}>
            <Heading eyebrow="In your own time" line1="Make room" line2="for the night." />
            <Txt v="body" color={c.text2} style={{ marginTop: 14, fontFamily: F.regular, fontSize: 15.5, lineHeight: 24 }}>
              Start with what feels possible. Even two rak‘ahs is a place to begin.
            </Txt>

            <View style={{ marginTop: 28, marginBottom: 24, alignItems: 'center' }}>
              <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: c.chip, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="moonOutline" size={30} color={c.text2} />
              </View>
            </View>

            <ListRow
              first
              title="A gentle wake-up"
              subtitle="Set a reminder for your quiet moment."
              right={<Toggle value={wake} onChange={setWake} accessibilityLabel="A gentle wake-up" />}
            />
            <ListRow
              title="Show Together when I wake"
              subtitle="Optional. No names or comparisons."
              right={<Toggle value={together} onChange={setTogether} accessibilityLabel="Show Together when I wake" />}
            />
            <Txt v="small" color={c.muted} style={{ marginTop: 16, fontFamily: F.regular, fontSize: 12, lineHeight: 19 }}>
              Optional. You can set or change your alarm later.{wake ? ' Your location is used only to find Fajr, and stays on your phone.' : ''}
            </Txt>
          </ScrollView>
          <Footer>
            <ArrowButton label="Continue" height={60} loading={busy} onPress={continueFromNight} />
          </Footer>
        </>
      )}

      {step === 'bismillah' && (
        <>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 40 }}>
            <Icon name="moonOutline" size={22} color={c.muted} />
            <Txt v="arabic" center style={{ marginTop: 14, fontFamily: F.arabic, fontSize: 44, lineHeight: 70 }} accessibilityLanguage="ar">
              بِسْمِ اللَّهِ
            </Txt>
            <Txt v="body" color={c.text2} center style={{ marginTop: 14, fontFamily: F.regular, fontSize: 16, lineHeight: 25 }}>
              May Allah accept your prayers{'\n'}and bring ease to your nights.
            </Txt>
          </View>
          <Footer note="May your nights be full of light">
            <ArrowButton label="Begin" height={60} onPress={finish} />
          </Footer>
        </>
      )}
    </Screen>
  );
}

function Heading({ eyebrow, line1, line2 }: { eyebrow: string; line1: string; line2: string }) {
  const c = usePalette();
  return (
    <>
      <Txt v="eyebrow" color={c.muted} style={{ marginTop: 40, letterSpacing: 1.5 }}>
        {eyebrow}
      </Txt>
      <Txt v="headline" style={{ marginTop: 14 }} accessibilityRole="header">
        {line1}
        {'\n'}
        <Txt v="headline" color={c.muted}>
          {line2}
        </Txt>
      </Txt>
    </>
  );
}

function Point({ icon, title, line }: { icon: IconName; title: string; line: string }) {
  const c = usePalette();
  return (
    <View style={{ flexDirection: 'row', gap: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: c.divider }}>
      <View style={{ paddingTop: 2 }}>
        <Icon name={icon} size={18} color={c.text2} />
      </View>
      <View style={{ flex: 1 }}>
        <Txt v="body" style={{ fontFamily: F.medium, fontSize: 15 }}>
          {title}
        </Txt>
        <Txt v="small" color={c.muted} style={{ marginTop: 3, fontFamily: F.regular, fontSize: 13, lineHeight: 18 }}>
          {line}
        </Txt>
      </View>
    </View>
  );
}

function Footer({ children, note }: { children: ReactNode; note?: string }) {
  const c = usePalette();
  return (
    <View style={{ paddingTop: 8, paddingBottom: 12 }}>
      {children}
      {note ? (
        <Txt v="small" color={c.muted} center style={{ marginTop: 12, fontFamily: F.regular, fontSize: 11 }}>
          {note}
        </Txt>
      ) : null}
    </View>
  );
}
