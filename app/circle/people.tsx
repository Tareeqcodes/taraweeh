/** Who is in the circle (never who is up), requests for its maker, and leaving or reporting it. */
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';
import { answerRequest, fetchPeople, leaveCircle, NAME_MAX, removePerson, renameCircle, reportCircle, whatWentWrong, type Person } from '../../src/circles/api';
import { useCircle } from '../../src/circles/store';
import { refreshCircles } from '../../src/circles/sync';
import { Button, ListRow, Sheet, Txt } from '../../src/ui/components';
import { NameField, NightScreen, Problem, useEvery } from '../../src/ui/Night';
import { F, night } from '../../src/ui/tokens';

const c = night;

export default function People() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const circle = useCircle(id);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);

  const load = useCallback(() => {
    fetchPeople(id).then(setPeople, (e) => setProblem(whatWentWrong(e)));
  }, [id]);
  useEvery(20_000, load);

  const act = async (f: () => Promise<unknown>, after: () => void = load) => {
    setProblem(null);
    try {
      await f();
      await refreshCircles();
      after();
    } catch (e) {
      setProblem(whatWentWrong(e));
    }
  };
  const home = () => router.dismissTo('/together');

  const leave = () =>
    Alert.alert(`Leave ${circle?.name}?`, circle?.mine ? 'The circle goes on with whoever joined it first after you.' : 'You can come back with a new invitation.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: () => void act(() => leaveCircle(id), home) },
    ]);
  const report = () =>
    Alert.alert(`Report ${circle?.name}?`, 'We’ll look at this circle’s name and the names in it. The others aren’t told.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Report', onPress: () => void act(() => reportCircle(id, ''), () => Alert.alert('Thank you', 'We’ll look into it.')) },
      { text: 'Report and leave', style: 'destructive', onPress: () => void act(() => reportCircle(id, '').then(() => leaveCircle(id)), home) },
    ]);
  const remove = (p: Person) =>
    Alert.alert(`Remove ${p.name}?`, 'The invitation code stops working too, so they can’t use it again. To invite others, send the new one.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => void act(() => removePerson(p.id)) },
    ]);

  const waiting = (people ?? []).filter((p) => !p.approved);
  return (
    <NightScreen title={circle?.name ?? 'People'}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, paddingBottom: 10 }}>
        <Problem text={problem} onRetry={people ? undefined : load} />
        {!people && !problem && <ActivityIndicator color={c.lavender} style={{ marginTop: 40 }} />}

        {waiting.length > 0 && <Label>Asking to join</Label>}
        {waiting.map((p) => (
          <View key={p.id} style={{ minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 8, borderBottomWidth: 1, borderBottomColor: c.divider }}>
            <Txt v="body" numberOfLines={1} style={{ flex: 1, fontFamily: F.semibold }}>
              {p.name}
            </Txt>
            <Small label="No" onPress={() => void act(() => answerRequest(p.id, false))} a11y={`Don’t let ${p.name} in`} />
            <Small label="Let in" on onPress={() => void act(() => answerRequest(p.id, true))} a11y={`Let ${p.name} in`} />
          </View>
        ))}

        {people && <Label>In this circle</Label>}
        {(people ?? [])
          .filter((p) => p.approved)
          .map((p) => (
            <View key={p.id} style={{ minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 8, borderBottomWidth: 1, borderBottomColor: c.divider }}>
              <Txt v="body" numberOfLines={1} style={{ flex: 1 }}>
                {p.name}
                <Txt v="body" color={c.muted}>
                  {p.me ? ' · you' : p.owner ? ' · made the circle' : ''}
                </Txt>
              </Txt>
              {circle?.mine && !p.me && <Small label="Remove" onPress={() => remove(p)} a11y={`Remove ${p.name}`} />}
            </View>
          ))}

        <View style={{ marginTop: 26 }}>
          <ListRow first title="Invite someone" onPress={() => router.push({ pathname: '/circle/invite', params: { id } })} chevron />
          {circle?.mine && <ListRow title="Change the name" onPress={() => setRenaming(circle.name)} chevron />}
        </View>

        <View style={{ flex: 1, minHeight: 30 }} />
        <Button label="Leave this circle" kind="ghost" onPress={leave} />
        <Pressable onPress={report} accessibilityRole="button" hitSlop={6} style={{ height: 40, alignItems: 'center', justifyContent: 'center' }}>
          <Txt v="small" color={c.muted}>
            Report this circle
          </Txt>
        </Pressable>
      </ScrollView>

      <Sheet visible={renaming !== null} onClose={() => setRenaming(null)}>
        <NameField label="What is it called?" value={renaming ?? ''} onChange={setRenaming} max={NAME_MAX} big autoFocus />
        <Problem text={problem} />
        <Button label="Save" disabled={!renaming?.trim()} onPress={() => void act(() => renameCircle(id, renaming!), () => setRenaming(null))} style={{ marginTop: 20 }} />
      </Sheet>
    </NightScreen>
  );
}

function Label({ children }: { children: string }) {
  return (
    <Txt v="label" color={c.muted} style={{ marginTop: 24, marginBottom: 2 }} accessibilityRole="header">
      {children}
    </Txt>
  );
}

function Small({ label, onPress, on, a11y }: { label: string; onPress: () => void; on?: boolean; a11y: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      hitSlop={4}
      style={({ pressed }) => ({ height: 38, paddingHorizontal: 16, borderRadius: 19, backgroundColor: on ? c.ink : c.surface, justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}
    >
      <Txt v="label" color={on ? c.onInk : c.ink}>
        {label}
      </Txt>
    </Pressable>
  );
}
