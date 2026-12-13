/** "Wake together": the circle's alarm, asked of each person. Their phone rings with it only after a yes. */
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { answerCircleAlarm, whatWentWrong } from '../../src/circles/api';
import { useCircle, useCircles } from '../../src/circles/store';
import { backToOwnAlarm, followCircle, refreshCircles } from '../../src/circles/sync';
import { alarmTimeHere, timeLabel, whenLabel } from '../../src/circles/time';
import { useAlarm } from '../../src/alarm/store';
import { openAlarmSettings, type AlarmStatus } from '../../src/alarm/schedule';
import { nightOfTime } from '../../src/store/encouragement';
import { refreshPlace, usePlace } from '../../src/prayer/place';
import { Button, Crescent, Screen, Txt } from '../../src/ui/components';
import { goBack, Problem } from '../../src/ui/Night';
import { F, night } from '../../src/ui/tokens';
import { PaletteOverride } from '../../src/ui/useTheme';

const c = night;
const BLOCKED: AlarmStatus[] = ['denied', 'notDetermined', 'needsNotifications'];

export default function WakeTogether() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const circle = useCircle(id);
  const place = usePlace();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<AlarmStatus | null>(null);
  const alarm = circle?.alarm;
  const time = timeLabel(alarm ? alarmTimeHere(alarm, place) : null);

  const run = async (f: () => Promise<boolean>) => {
    setBusy(true);
    setProblem(null);
    try {
      if (await f()) return goBack();
    } catch (e) {
      setProblem(whatWentWrong(e));
    }
    setBusy(false);
  };
  const yes = () =>
    run(async () => {
      // Fajr should be theirs, not only their time zone's.
      if (alarm?.kind === 'fajr') await refreshPlace({ ask: true });
      await answerCircleAlarm(id, 'circle');
      const status = await followCircle({ ...circle!, choice: 'circle' }, { ask: true });
      await refreshCircles();
      if (status === null || status === 'unsupported' || status === 'needsUpdate') {
        setProblem('The alarm couldn’t be set on this phone.');
        return false;
      }
      setBlocked(BLOCKED.includes(status) ? status : null);
      return !BLOCKED.includes(status);
    });
  const own = () =>
    run(async () => {
      await answerCircleAlarm(id, 'own');
      if (useAlarm.getState().circle?.id === id) await backToOwnAlarm();
      await refreshCircles();
      return true;
    });
  const notNow = () => {
    useCircles.setState((x) => ({ notNow: { ...x.notNow, [id]: nightOfTime(Date.now()) } }));
    goBack();
  };

  return (
    <PaletteOverride value={night}>
      <Screen bg={c.bg}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Crescent width={64} />
          <Txt v="body" color={c.muted} center style={{ marginTop: 26, fontSize: 15 }}>
            {circle?.name ?? 'Your circle'} invites you to
          </Txt>
          <Txt v="title" center style={{ marginTop: 4, fontSize: 32, lineHeight: 38 }} accessibilityRole="header">
            Wake together
          </Txt>
          <Txt v="title" center accessibilityLabel={time} style={{ marginTop: 28, fontFamily: F.regular, fontSize: 72, lineHeight: 80, letterSpacing: -2 }}>
            {time.split(':')[0]}
            <Txt v="title" color={c.amber} style={{ fontFamily: F.regular, fontSize: 72, lineHeight: 80 }}>
              :
            </Txt>
            {time.split(':')[1]}
          </Txt>
          <Txt v="body" color={c.text2} center style={{ marginTop: 6, fontSize: 15 }}>
            {!alarm ? 'The alarm was turned off.' : alarm.kind === 'fixed' ? 'Every night, the same time for everyone' : `Every night, ${whenLabel(alarm).toLowerCase().replace('fajr', 'your Fajr')}`}
          </Txt>
        </View>
        <Problem text={problem} />
        {blocked ? (
          <>
            <Txt v="body" color={c.text2} center style={{ marginBottom: 14 }}>
              Allow alarms for Tahajjud Buddy so it can wake you.
            </Txt>
            <Button label="Open settings" onPress={() => void openAlarmSettings(blocked)} />
            <Button label="Done" kind="ghost" onPress={goBack} style={{ marginTop: 4, marginBottom: 8 }} />
          </>
        ) : (
          <>
            {alarm && (
              <>
                <Button label={`Yes, wake me with ${circle!.name}`} loading={busy} onPress={() => void yes()} />
                <Button label="Keep my own alarm" kind="secondary" disabled={busy} onPress={() => void own()} style={{ marginTop: 10, height: 52, backgroundColor: c.surface }} />
              </>
            )}
            <Button label="Not now" kind="ghost" onPress={notNow} style={{ marginTop: 4, marginBottom: 8 }} />
          </>
        )}
      </Screen>
    </PaletteOverride>
  );
}
