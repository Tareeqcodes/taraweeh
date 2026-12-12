/**
 * The moment after prayer (12 Dec design): a crescent, how many nights in a
 * row, one line of encouragement, and Done. No week dots, no details: what
 * was recited and hinted is in Your nights (app/night.tsx), and hinted ayahs
 * are already on the revise list (see app/prayer.tsx).
 */
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { encouragement, nightOfTime } from '../src/store/encouragement';
import { hintCount } from '../src/store/history';
import { useSessions } from '../src/store/sessions';
import { Button, Screen, Txt } from '../src/ui/components';
import { F } from '../src/ui/tokens';
import { usePalette } from '../src/ui/useTheme';

export default function Summary() {
  const c = usePalette();
  const { id } = useLocalSearchParams<{ id: string }>();
  const sessions = useSessions((x) => x.sessions);
  const saved = useSessions((x) => x.nights);
  const session = sessions.find((s) => s.id === id);
  const done = () => (router.canGoBack() ? router.back() : router.replace('/'));

  // Nights saved before `nights` existed come from the sessions themselves.
  const nights = [...saved, ...sessions.map((s) => nightOfTime(s.startedAt))];
  const { title, line } = session
    ? encouragement(nights, nightOfTime(session.startedAt), hintCount(session) > 0)
    : { title: 'Your night is complete', line: 'Rest now, and come back tomorrow.' };

  return (
    <Screen>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 24 }}>
        <Svg width={105} height={110} viewBox="0 0 105 110" accessible={false}>
          <Path d="M55 0A55 55 0 1 0 104.4 79A47 47 0 0 1 55 0Z" fill={c.amber} />
        </Svg>
        <Txt v="heading" center style={{ marginTop: 44, fontFamily: F.extrabold, fontSize: 36, lineHeight: 42, letterSpacing: -1.2 }} accessibilityRole="header">
          {title}
        </Txt>
        <Txt v="body" color={c.text2} center style={{ marginTop: 14, maxWidth: 300, fontFamily: F.regular, fontSize: 17, lineHeight: 25 }}>
          {line}
        </Txt>
      </View>
      <Button label="Done" onPress={done} style={{ marginBottom: 10 }} />
    </Screen>
  );
}
