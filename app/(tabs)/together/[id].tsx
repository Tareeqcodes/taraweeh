/**
 * Inside a circle: how many are up tonight (never who), one button to wake
 * the others, the alarm everyone shares, and two switches that are only yours.
 */
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COUNTED_FROM, hideTonight, leaveCircle, setMayWake, wakeOthers, whatWentWrong, type Circle } from '../../../src/circles/api';
import { savePhone } from '../../../src/circles/push';
import { useCircle, useCircles } from '../../../src/circles/store';
import { refreshCircles } from '../../../src/circles/sync';
import { alarmTimeHere, inLastThird, timeLabel, whenLabel } from '../../../src/circles/time';
import { useTonightNumber } from '../../../src/journey/store';
import { useMinute, usePlace } from '../../../src/prayer/place';
import { Button, Icon, PageTitle, TintButton, Toggle, Txt } from '../../../src/ui/components';
import { Problem, UpDots } from '../../../src/ui/Night';
import { F, GUTTER, night } from '../../../src/ui/tokens';
import { PaletteOverride } from '../../../src/ui/useTheme';

const c = night;
const REFRESH_MS = 30_000;

export default function CircleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const circle = useCircle(id);
  const tonight = useTonightNumber();
  const insets = useSafeAreaInsets();
  const [problem, setProblem] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void refreshCircles();
      const t = setInterval(() => void refreshCircles(), REFRESH_MS);
      return () => clearInterval(t);
    }, []),
  );

  // The circle has an alarm they haven't answered yet: ask once a night.
  const askAlarm = !!circle?.approved && !!circle.alarm && circle.choice === null;
  useFocusEffect(
    useCallback(() => {
      if (askAlarm && useCircles.getState().notNow[id] !== tonight) router.push({ pathname: '/circle/wake', params: { id } });
    }, [askAlarm, id, tonight]),
  );

  /** Show the change at once, then make it real; put it back if that fails. */
  const change = async (patch: Partial<Circle>, send: () => Promise<unknown>) => {
    const before = useCircles.getState().circles;
    useCircles.setState({ circles: before.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
    setProblem(null);
    try {
      await send();
      await refreshCircles();
    } catch (e) {
      useCircles.setState({ circles: before });
      setProblem(whatWentWrong(e));
    }
  };

  return (
    <PaletteOverride value={night}>
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top, paddingHorizontal: GUTTER }}>
        <View style={{ height: 44, flexDirection: 'row', alignItems: 'center' }}>
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/together'))}
            accessibilityRole="button"
            accessibilityLabel="Back to Together"
            style={{ height: 44, marginLeft: -12, paddingRight: 12, flexDirection: 'row', alignItems: 'center' }}
          >
            <View style={{ width: 44, alignItems: 'center' }}>
              <Icon name="chevronLeft" color={c.ink} />
            </View>
            <Txt v="label" color={c.muted}>
              Together
            </Txt>
          </Pressable>
          <View style={{ flex: 1 }} />
          {circle?.approved && (
            <Pressable
              onPress={() => router.push({ pathname: '/circle/people', params: { id } })}
              accessibilityRole="button"
              accessibilityLabel={circle.waiting > 0 ? `People. ${circle.waiting} waiting for your answer` : 'People'}
              style={{ width: 44, height: 44, marginRight: -10, alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon name="people" color={c.ink} />
              {circle.waiting > 0 && <View style={{ position: 'absolute', top: 9, right: 7, width: 10, height: 10, borderRadius: 5, backgroundColor: c.amber, borderWidth: 2, borderColor: c.bg }} />}
            </Pressable>
          )}
        </View>

        {!circle ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Txt v="body" color={c.text2} center>
              You’re not in this circle any more.
            </Txt>
          </View>
        ) : !circle.approved ? (
          <>
            <PageTitle>{circle.name}</PageTitle>
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Txt v="heading" center>
                Almost in
              </Txt>
              <Txt v="body" color={c.text2} center style={{ maxWidth: 270 }}>
                The person who made this circle can let you in.
              </Txt>
            </View>
            <Problem text={problem} />
            <Button
              label="Take back my request"
              kind="ghost"
              onPress={() => void leaveCircle(id).then(refreshCircles).then(() => router.dismissTo('/together'), (e) => setProblem(whatWentWrong(e)))}
              style={{ marginBottom: 10 }}
            />
          </>
        ) : (
          <Inside circle={circle} change={change} problem={problem} />
        )}
      </View>
    </PaletteOverride>
  );
}

function Inside({ circle, change, problem }: { circle: Circle; change: (patch: Partial<Circle>, send: () => Promise<unknown>) => Promise<void>; problem: string | null }) {
  const { id } = circle;
  const place = usePlace();
  const now = useMinute();
  const tonight = useTonightNumber();
  const woke = useCircles((x) => x.woke[id] === tonight);
  const [noPush, setNoPush] = useState<'refused' | 'unavailable' | null>(null);
  const isTime = place ? inLastThird(place, now) : false;

  const wake = () =>
    change({}, async () => {
      await wakeOthers(id);
      useCircles.setState((x) => ({ woke: { ...x.woke, [id]: tonight } }));
    });

  const allowWake = async (on: boolean) => {
    if (on) {
      const r = await savePhone({ ask: true });
      setNoPush(r === 'saved' ? null : r);
      if (r !== 'saved') return;
    }
    await change({ mayWake: on }, () => setMayWake(id, on));
  };

  const alarm = circle.alarm;
  const openAlarm = circle.mine || alarm ? () => router.push({ pathname: circle.mine ? '/circle/alarm' : '/circle/wake', params: { id } }) : undefined;

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
      <PageTitle>{circle.name}</PageTitle>

      <View style={{ flexGrow: 1, minHeight: 300, alignItems: 'center', justifyContent: 'center', paddingVertical: 24 }}>
        {circle.members < 2 ? (
          <>
            <Txt v="heading" center>
              Just you, for now
            </Txt>
            <Txt v="body" color={c.text2} center style={{ marginTop: 6, maxWidth: 260 }}>
              Invite the people you’d like to rise with.
            </Txt>
            <TintButton label="Invite someone" height={50} onPress={() => router.push({ pathname: '/circle/invite', params: { id } })} style={{ marginTop: 26 }} />
          </>
        ) : (
          <>
            {circle.up !== null ? (
              <View accessible accessibilityLabel={`${circle.up} of ${circle.members} are up tonight`} style={{ alignItems: 'center' }}>
                <UpDots up={circle.up} of={circle.members} />
                <Txt v="title" style={{ marginTop: 22, fontSize: 64, lineHeight: 70, letterSpacing: -2.4 }}>
                  {circle.up}{' '}
                  <Txt v="title" color="#6E6890" style={{ fontFamily: F.bold, fontSize: 64, lineHeight: 70, letterSpacing: -2.4 }}>
                    of {circle.members}
                  </Txt>
                </Txt>
                <Txt v="body" color={c.text2} style={{ marginTop: 6 }}>
                  {circle.up === 1 ? 'is up tonight' : 'are up tonight'}
                </Txt>
              </View>
            ) : (
              <Txt v="heading" center>
                {circle.someoneUp ? 'Someone is up' : 'Quiet for now'}
              </Txt>
            )}
            <Txt v="small" color={c.muted} center style={{ marginTop: 4, fontFamily: F.regular }}>
              {circle.up !== null ? 'Never who. Cleared tomorrow.' : `Numbers show from ${COUNTED_FROM} people.`}
            </Txt>
            <TintButton label={woke ? 'Sent for tonight' : 'Wake the others'} height={50} disabled={!isTime || woke} onPress={() => void wake()} style={{ marginTop: 26 }} />
            {!isTime && !woke && (
              <Txt v="small" color={c.muted} center style={{ marginTop: 10, fontFamily: F.regular }}>
                In the last third of the night
              </Txt>
            )}
          </>
        )}
        <Problem text={problem} />
      </View>

      <Pressable
        onPress={openAlarm}
        disabled={!openAlarm}
        accessibilityRole={openAlarm ? 'button' : undefined}
        style={({ pressed }) => ({ minHeight: 62, paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.divider, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.7 : 1 })}
      >
        <View style={{ flex: 1 }}>
          <Txt v="body" style={{ fontFamily: F.semibold }}>
            {alarm ? `Circle alarm · ${timeLabel(alarmTimeHere(alarm, place, now))}` : 'Circle alarm'}
          </Txt>
          <Txt v="small" color={c.muted} style={{ fontFamily: F.regular }}>
            {!alarm
              ? circle.mine
                ? 'Set one time to wake together'
                : 'Not set yet'
              : circle.choice === 'circle'
                ? `${whenLabel(alarm)} · ${circle.ready} of ${circle.waking} phone${circle.waking === 1 ? '' : 's'} ready`
                : circle.choice === 'own'
                  ? 'You keep your own alarm'
                  : 'Wake together?'}
          </Txt>
        </View>
        {openAlarm && <Icon name="chevronRight" size={16} color={c.muted} />}
      </Pressable>
      <Switch label="Circle may wake me" value={circle.mayWake} onChange={(v) => void allowWake(v)} />
      {noPush && (
        <Pressable onPress={() => noPush === 'refused' && void Linking.openSettings()} disabled={noPush !== 'refused'} style={{ paddingBottom: 12 }} accessibilityLiveRegion="polite">
          <Txt v="small" color={c.coral} style={{ fontFamily: F.regular }}>
            {noPush === 'refused' ? 'Allow notifications in your phone’s settings first. Open settings' : 'This phone can’t receive circle notifications yet.'}
          </Txt>
        </Pressable>
      )}
      <Switch label="Hide me tonight" value={circle.hidden} onChange={(v) => void change({ hidden: v }, () => hideTonight(id, v))} />
      <View style={{ height: 8 }} />
    </ScrollView>
  );
}

function Switch({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ minHeight: 54, borderTopWidth: 1, borderTopColor: c.divider, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Txt v="body">{label}</Txt>
      <Toggle value={value} onChange={onChange} accessibilityLabel={label} onColor={c.lavender} knobColor={c.bg} />
    </View>
  );
}
