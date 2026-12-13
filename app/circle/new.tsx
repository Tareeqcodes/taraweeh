/** Make a circle: its maker types any name; only the people they invite ever see it. */
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useAuth } from '../../src/auth/useAuth';
import { makeCircle, NAME_MAX, PERSON_MAX, whatWentWrong } from '../../src/circles/api';
import { refreshCircles } from '../../src/circles/sync';
import { Button } from '../../src/ui/components';
import { NameField, NightScreen, Problem, SignInFirst } from '../../src/ui/Night';

const firstName = (name?: string) => (name ?? '').split(/\s+/)[0].slice(0, PERSON_MAX);

export default function NewCircle() {
  const profile = useAuth((x) => x.profile);
  const [name, setName] = useState('');
  const [typed, setTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const person = typed ?? firstName(profile?.name);

  const make = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const id = await makeCircle(name, person);
      await refreshCircles();
      router.replace({ pathname: '/together/[id]', params: { id } });
      router.push({ pathname: '/circle/invite', params: { id } });
    } catch (e) {
      setProblem(whatWentWrong(e));
      setBusy(false);
    }
  };

  return (
    <NightScreen title="New circle">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', gap: 34, paddingVertical: 24 }}>
        <NameField label="What is it called?" value={name} onChange={setName} max={NAME_MAX} placeholder="Five Star" big autoFocus={!!profile} />
        <NameField label="Your name in it" value={person} onChange={setTyped} max={PERSON_MAX} />
      </ScrollView>
      <Problem text={problem} />
      <View style={{ paddingBottom: 10 }}>
        <Button label="Make the circle" loading={busy} disabled={!name.trim() || !person.trim()} onPress={() => void make()} />
      </View>
      <SignInFirst why="A circle is for people who know each other, so each person signs in." />
    </NightScreen>
  );
}
