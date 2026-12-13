/**
 * Alarm tab (2026 redesign, "Wake gently."): tonight's wake-up time and what
 * the full-screen alarm shows. The recitation is the app's suggestion,
 * Al-Isra 17:79, in the user's reciter's voice (not user-selectable for now).
 */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState, Pressable, ScrollView, View } from 'react-native';
import { alarmStatus, applyAlarm, openAlarmSettings, type AlarmStatus } from '../../src/alarm/schedule';
import { useAlarm } from '../../src/alarm/store';
import { keepMyOwn } from '../../src/circles/sync';
import { whenLabel } from '../../src/circles/time';
import { reciterById } from '../../src/data/reciters';
import { alarmBeforeFajr, clock, minutesBeforeFajr } from '../../src/prayer/fajr';
import { refreshPlace, useNextFajr, usePlace } from '../../src/prayer/place';
import { useSettings } from '../../src/store/settings';
import { AppHeader, ArrowButton, ListRow, Screen, Toggle, Txt } from '../../src/ui/components';
import { F } from '../../src/ui/tokens';
import { usePalette } from '../../src/ui/useTheme';
import { WakeTimeSheet } from '../../src/ui/WakeTimeSheet';

const NOTES: Partial<Record<AlarmStatus, { text: string; action?: string }>> = {
  needsUpdate: { text: 'Install the latest version of Tahajjud Buddy to turn on the alarm.' },
  unsupported: { text: 'The alarm couldn’t be set on this phone.' },
  backup: { text: 'On this iPhone the alarm is a notification. Turn silent mode off and the volume up so you hear it.' },
  needsNotifications: { text: 'Allow notifications so the alarm can show on your screen.', action: 'Allow' },
  notDetermined: { text: 'Allow alarms to finish setting it up.', action: 'Allow' },
  denied: { text: 'Allow alarms for Tahajjud Buddy so it can wake you.', action: 'Open settings' },
  needsFullScreen: { text: 'Allow full-screen alarms so it shows over your lock screen.', action: 'Open settings' },
};

export default function Alarm() {
  const c = usePalette();
  const alarm = useAlarm();
  const reciter = useSettings((x) => x.reciter);
  const place = usePlace();
  const fajr = useNextFajr();
  const [status, setStatus] = useState<AlarmStatus | null>(null);
  const [editing, setEditing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      const read = () => void alarmStatus().then((s) => live && setStatus(s));
      read();
      // Back from the phone's settings, where something may have been allowed.
      const sub = AppState.addEventListener('change', (st) => st === 'active' && read());
      return () => {
        live = false;
        sub.remove();
      };
    }, []),
  );

  // "Allow": ask in the app where the phone still lets us, else its settings.
  const allow = async (s: AlarmStatus) => {
    if (s === 'notDetermined') return reschedule(true);
    if (s === 'needsNotifications') {
      const after = await applyAlarm({ ask: true });
      setStatus(after);
      if (after !== 'needsNotifications') return;
    }
    await openAlarmSettings(s);
  };

  const reschedule = async (ask = false) => setStatus(await applyAlarm({ ask }));

  const defaultTime = () => (place ? alarmBeforeFajr(place, 60) : { hour: 3, minute: 30 });
  const hour = alarm.hour ?? defaultTime().hour;
  const minute = alarm.minute ?? defaultTime().minute;
  const before = place ? minutesBeforeFajr(place, hour, minute) : null;

  const toggle = async (on: boolean) => {
    if (on && alarm.hour === null) {
      // First time: find Fajr properly, then suggest an hour before it.
      const p = await refreshPlace({ ask: true });
      const t = p ? alarmBeforeFajr(p, 60) : { hour: 3, minute: 30 };
      useAlarm.getState().set({ hour: t.hour, minute: t.minute });
    }
    keepMyOwn();
    useAlarm.getState().set({ enabled: on });
    await reschedule(on);
  };

  const setOption = (patch: Partial<Pick<typeof alarm, 'prayingNow' | 'wudu' | 'recitation'>>) => {
    useAlarm.getState().set(patch);
    if (patch.recitation !== undefined) void reschedule();
  };

  const note = status && alarm.enabled ? NOTES[status] : status === 'needsUpdate' || status === 'unsupported' ? NOTES[status] : undefined;

  return (
    <Screen edges={['top']}>
      <AppHeader
        right={
          fajr ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} accessible accessibilityLabel={`Fajr at ${fajr.label}`}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.amber }} />
              <Txt v="small" color={c.text2} style={{ fontFamily: F.regular, fontSize: 12 }}>
                Fajr {fajr.label}
              </Txt>
            </View>
          ) : null
        }
      />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
        <Txt v="headline" style={{ marginTop: 26, fontSize: 36, lineHeight: 40 }} accessibilityRole="header">
          Wake gently.
        </Txt>
        <Txt v="body" color={c.text2} style={{ marginTop: 10, fontFamily: F.regular, fontSize: 14 }}>
          A quiet start, before the day begins.
        </Txt>

        <View style={{ marginTop: 24, paddingBottom: 18, borderBottomWidth: 1, borderBottomColor: c.divider }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Txt v="eyebrow" color={c.muted}>
              Tonight’s alarm
            </Txt>
            <Toggle value={alarm.enabled} onChange={(v) => void toggle(v)} accessibilityLabel="Tonight’s alarm" />
          </View>
          <Pressable
            onPress={() => setEditing(true)}
            accessibilityRole="button"
            accessibilityLabel={`Wake-up time ${clock(new Date(2000, 0, 1, hour, minute))}. Change`}
            style={({ pressed }) => ({ marginTop: 10, alignSelf: 'flex-start', opacity: pressed ? 0.6 : alarm.enabled ? 1 : 0.45 })}
          >
            <Txt v="title" style={{ fontFamily: F.mono, fontSize: 56, lineHeight: 66, letterSpacing: -1.5 }}>
              {clock(new Date(2000, 0, 1, hour, minute))}
            </Txt>
          </Pressable>
          <Txt v="small" color={c.muted} style={{ marginTop: 2, fontFamily: F.regular, fontSize: 12 }}>
            {alarm.circle ? `With ${alarm.circle.name} · ${whenLabel(alarm.circle)}` : before !== null && fajr ? `${before} minutes before Fajr · ${fajr.label}` : 'Every night'}
            {place?.source === 'timezone' ? ' · approximate' : ''}
          </Txt>
          {note && (
            <View style={{ marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityLiveRegion="polite">
              <Txt v="small" color={c.text2} style={{ flex: 1, fontFamily: F.regular, fontSize: 12.5 }}>
                {note.text}
              </Txt>
              {note.action && status && (
                <Pressable
                  onPress={() => void allow(status)}
                  accessibilityRole="button"
                  hitSlop={8}
                >
                  <Txt v="small" style={{ fontFamily: F.semibold }}>
                    {note.action}
                  </Txt>
                </Pressable>
              )}
            </View>
          )}
        </View>

        <Txt v="eyebrow" color={c.muted} style={{ marginTop: 26 }}>
          On your full-screen alarm
        </Txt>
        <Txt v="small" color={c.muted} style={{ marginTop: 6, marginBottom: 4, fontFamily: F.regular, fontSize: 12 }}>
          Keep only what helps you rise.
        </Txt>
        <ListRow
          icon="people"
          title="Praying now"
          subtitle="A little company, across the world"
          right={<Toggle value={alarm.prayingNow} onChange={(v) => setOption({ prayingNow: v })} accessibilityLabel="Show who is praying now" />}
        />
        <ListRow
          icon="droplet"
          title="A moment for wudu"
          subtitle="A reminder after “I’m awake”"
          right={<Toggle value={alarm.wudu} onChange={(v) => setOption({ wudu: v })} accessibilityLabel="Show a wudu reminder" />}
        />
        <ListRow
          icon="speaker"
          title="Wake with recitation"
          subtitle={`Al-Isra 17:79 · ${reciterById(reciter).short}`}
          right={<Toggle value={alarm.recitation} onChange={(v) => setOption({ recitation: v })} accessibilityLabel="Wake with recitation" />}
        />

        <ArrowButton label="Preview alarm" icon="play" style={{ marginTop: 26 }} onPress={() => router.push({ pathname: '/alarm-ring', params: { preview: '1' } })} />
      </ScrollView>

      {editing && (
        <WakeTimeSheet
          hour={hour}
          minute={minute}
          place={place}
          onClose={() => setEditing(false)}
          onSave={(h, m) => {
            setEditing(false);
            keepMyOwn();
            useAlarm.getState().set({ hour: h, minute: m });
            void reschedule(alarm.enabled);
          }}
        />
      )}
    </Screen>
  );
}
