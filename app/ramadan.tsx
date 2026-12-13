/** Asked once, the evening before: when is your first fast? Countries sight the moon differently. */
import { router } from 'expo-router';
import { View } from 'react-native';
import { dayLabel } from '../src/journey/month';
import { useFirstFastQuestion, useJourney } from '../src/journey/store';
import { Button, Crescent, Screen, Txt } from '../src/ui/components';
import { F } from '../src/ui/tokens';
import { usePalette } from '../src/ui/useTheme';

export default function Ramadan() {
  const c = usePalette();
  const ask = useFirstFastQuestion();
  const { goal, setFirstFast, askLater } = useJourney();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const answer = (day: number) => {
    if (ask) setFirstFast(ask.year, day);
    // Ramadan is a good night to choose something to work towards.
    if (goal) close();
    else router.replace('/goal');
  };

  return (
    <Screen>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Crescent width={64} />
        <Txt v="title" center style={{ marginTop: 26, fontSize: 32, lineHeight: 38 }} accessibilityRole="header">
          When is your first fast?
        </Txt>
        <Txt v="body" color={c.text2} center style={{ marginTop: 10, maxWidth: 290, fontFamily: F.regular }}>
          Countries sight the moon differently, so the app follows yours.
        </Txt>
      </View>
      {ask ? (
        <>
          <Button label={dayLabel(ask.days[0])} onPress={() => answer(ask.days[0])} />
          <Button label={dayLabel(ask.days[1])} kind="secondary" onPress={() => answer(ask.days[1])} style={{ marginTop: 10 }} />
          <Button
            label="Not announced yet"
            kind="ghost"
            onPress={() => {
              askLater();
              close();
            }}
            style={{ marginTop: 4, marginBottom: 8 }}
          />
        </>
      ) : (
        <Button label="Done" onPress={close} style={{ marginBottom: 10 }} />
      )}
    </Screen>
  );
}
