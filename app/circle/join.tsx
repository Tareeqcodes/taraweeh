/** Join with a code (typed, or from the QR code's link): see whose circle it is, then ask to come in. */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { useAuth } from '../../src/auth/useAuth';
import { joinCircle, lookUpInvite, PERSON_MAX, whatWentWrong } from '../../src/circles/api';
import { savePhone } from '../../src/circles/push';
import { refreshCircles } from '../../src/circles/sync';
import { Button, Txt } from '../../src/ui/components';
import { NameField, NightScreen, Problem, SignInFirst } from '../../src/ui/Night';
import { F, night } from '../../src/ui/tokens';

const c = night;
const LENGTH = 6;
const tidy = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, LENGTH);

export default function JoinCircle() {
  const params = useLocalSearchParams<{ code?: string }>();
  const profile = useAuth((x) => x.profile);
  const [code, setCode] = useState(tidy(params.code ?? ''));
  const [found, setFound] = useState<{ id: string; name: string; members: number } | null>(null);
  const [typed, setTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const person = typed ?? (profile?.name ?? '').split(/\s+/)[0].slice(0, PERSON_MAX);

  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    setProblem(null);
    await f().catch((e) => setProblem(whatWentWrong(e)));
    setBusy(false);
  };
  const look = () =>
    run(async () => {
      const x = await lookUpInvite(code);
      if (!x) return setProblem('That code doesn’t work. Ask for a new one.');
      if (!x.already) return setFound(x);
      await refreshCircles();
      router.replace({ pathname: '/together/[id]', params: { id: x.id } });
    });
  const ask = () =>
    run(async () => {
      if (!(await joinCircle(code, person))) return setProblem('That code doesn’t work any more. Ask for a new one.');
      // So they can be told when they're let in.
      await savePhone({ ask: true });
      await refreshCircles();
      router.replace({ pathname: '/together/[id]', params: { id: found!.id } });
    });

  return (
    <NightScreen title="Join a circle">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingVertical: 24 }}>
        {found ? (
          <View style={{ gap: 34 }}>
            <View>
              <Txt v="small" color={c.muted}>
                You’re invited to
              </Txt>
              <Txt v="title" style={{ marginTop: 4, fontSize: 34, lineHeight: 40 }} accessibilityRole="header">
                {found.name}
              </Txt>
              <Txt v="body" color={c.text2} style={{ marginTop: 4 }}>
                {found.members === 1 ? '1 person' : `${found.members} people`}
              </Txt>
            </View>
            <NameField label="The name they’ll see" value={person} onChange={setTyped} max={PERSON_MAX} />
          </View>
        ) : (
          <>
            <Txt v="small" color={c.muted} center>
              The code they gave you
            </Txt>
            <TextInput
              value={code}
              onChangeText={(x) => setCode(tidy(x))}
              placeholder="KMR7TP"
              placeholderTextColor="rgba(244,239,255,0.2)"
              selectionColor={c.lavender}
              autoCapitalize="characters"
              autoCorrect={false}
              autoComplete="off"
              autoFocus={!!profile && !code}
              maxFontSizeMultiplier={1.2}
              accessibilityLabel="Invitation code, six letters and numbers"
              style={{ marginTop: 10, paddingVertical: 10, textAlign: 'center', color: c.ink, fontFamily: F.extrabold, fontSize: 44, letterSpacing: 6 }}
            />
          </>
        )}
      </ScrollView>
      <Problem text={problem} />
      <View style={{ paddingBottom: 10 }}>
        {found ? (
          <Button label={`Ask to join ${found.name}`} loading={busy} disabled={!person.trim()} onPress={() => void ask()} />
        ) : (
          <Button label="Continue" loading={busy} disabled={code.length < LENGTH || !profile} onPress={() => void look()} />
        )}
      </View>
      <SignInFirst why="A circle is for people who know each other, so each person signs in." />
    </NightScreen>
  );
}
