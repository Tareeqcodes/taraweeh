/** The circle's maker sets one time for everyone. Each person still says yes before their phone rings. */
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { answerCircleAlarm, setCircleAlarm, whatWentWrong } from '../../src/circles/api';
import { useCircle, useCircles } from '../../src/circles/store';
import { followCircle, refreshCircles } from '../../src/circles/sync';
import { alarmTimeHere, timeLabel, whenLabel } from '../../src/circles/time';
import { usePlace } from '../../src/prayer/place';
import { Button, Icon, Txt } from '../../src/ui/components';
import { goBack, NightScreen, Problem } from '../../src/ui/Night';
import { F, night } from '../../src/ui/tokens';
import { WakeTimeSheet } from '../../src/ui/WakeTimeSheet';

const c = night;
const BEFORE_FAJR = [30, 60, 90, 120];
type Choice = { kind: 'fajr'; minutes: number } | { kind: 'fixed'; time: string };

export default function CircleAlarmScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const circle = useCircle(id);
  const place = usePlace();
  const [choice, setChoice] = useState<Choice>(circle?.alarm ?? { kind: 'fajr', minutes: 60 });
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const here = alarmTimeHere(choice, place);

  const save = async (a: Choice | null) => {
    setBusy(true);
    setProblem(null);
    try {
      await setCircleAlarm(id, a);
      // Whoever sets it wakes with it, unless they had said they keep their own.
      if (a && circle?.choice !== 'own') await answerCircleAlarm(id, 'circle');
      await refreshCircles();
      const now = useCircles.getState().circles.find((x) => x.id === id);
      if (now?.choice === 'circle') await followCircle(now, { ask: true });
      await refreshCircles();
      goBack();
    } catch (e) {
      setProblem(whatWentWrong(e));
      setBusy(false);
    }
  };

  return (
    <NightScreen title="Circle alarm">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 16 }}>
        <View style={{ alignItems: 'center', paddingVertical: 30 }}>
          <Txt v="title" style={{ fontFamily: F.regular, fontSize: 72, lineHeight: 80, letterSpacing: -2 }}>
            {timeLabel(here)}
          </Txt>
          <Txt v="body" color={c.text2} center style={{ marginTop: 4 }}>
            {choice.kind === 'fajr' ? `${whenLabel(choice)}, here` : whenLabel(choice)}
          </Txt>
        </View>
        <View accessibilityRole="radiogroup">
          {BEFORE_FAJR.map((minutes) => (
            <Option key={minutes} title={whenLabel({ kind: 'fajr', minutes })} on={choice.kind === 'fajr' && choice.minutes === minutes} onPress={() => setChoice({ kind: 'fajr', minutes })} />
          ))}
          <Option title={choice.kind === 'fixed' ? `Everyone at ${choice.time}` : 'One clock time for everyone'} line="For people in the same city" on={choice.kind === 'fixed'} onPress={() => setPicking(true)} />
        </View>
        <Txt v="small" color={c.muted} style={{ marginTop: 16, fontFamily: F.regular, lineHeight: 19 }}>
          “Before Fajr” follows each person’s own Fajr, wherever they are. Nobody’s phone rings until they say yes.
        </Txt>
      </ScrollView>
      <Problem text={problem} />
      <Button label="Set for the circle" loading={busy} onPress={() => void save(choice)} />
      {circle?.alarm ? <Button label="Turn it off for everyone" kind="ghost" disabled={busy} onPress={() => void save(null)} style={{ marginTop: 4, marginBottom: 6 }} /> : <View style={{ height: 10 }} />}
      {picking && (
        <WakeTimeSheet
          hour={here?.hour ?? 4}
          minute={here?.minute ?? 30}
          place={null}
          onClose={() => setPicking(false)}
          onSave={(hour, minute) => {
            setPicking(false);
            setChoice({ kind: 'fixed', time: timeLabel({ hour, minute }) });
          }}
        />
      )}
    </NightScreen>
  );
}

function Option({ title, line, on, onPress }: { title: string; line?: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      style={({ pressed }) => ({ minHeight: 56, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: c.divider, opacity: pressed ? 0.7 : 1 })}
    >
      <View style={{ flex: 1 }}>
        <Txt v="body" style={{ fontFamily: on ? F.semibold : F.medium }}>
          {title}
        </Txt>
        {line && (
          <Txt v="small" color={c.muted} style={{ fontFamily: F.regular }}>
            {line}
          </Txt>
        )}
      </View>
      {on && <Icon name="check" size={18} color={c.amber} />}
    </Pressable>
  );
}
