/**
 * One past night, opened from Your nights: what you recited and where you
 * needed help. (Right after prayer, app/summary.tsx shows instead.)
 */
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, View } from 'react-native';
import { surahInfo } from '../src/data/surahs';
import { clockTime, durationMinutes, hintCount, hintedIn, listAyahs, nightLabel, recitedIn, sessionRange } from '../src/store/history';
import { useSessions } from '../src/store/sessions';
import { Button, Icon, Screen, TickStrip, Txt } from '../src/ui/components';
import { F } from '../src/ui/tokens';
import { usePalette } from '../src/ui/useTheme';

export default function Night() {
  const c = usePalette();
  const { id } = useLocalSearchParams<{ id: string }>();
  const session = useSessions((x) => x.sessions.find((y) => y.id === id));
  const goHome = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (!session) {
    return (
      <Screen>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
          <Txt v="body" color={c.text2}>
            This night isn’t saved any more.
          </Txt>
          <Button label="Done" onPress={goHome} style={{ alignSelf: 'stretch' }} />
        </View>
      </Screen>
    );
  }

  const info = surahInfo(session.surah);
  const recited = recitedIn(session);
  const hinted = hintedIn(session);
  const hints = hintCount(session);
  const fromMemory = recited.filter((a) => !hinted.includes(a)).length;
  const finished = recited.includes(info.ayahs);
  const minutes = durationMinutes(session);
  const rakahs = session.rakahs ?? 1;
  // Deep coral reads on cream; the brighter coral reads on navy.
  const hintColor = c.scheme === 'dark' ? c.coral : '#B8411A';

  return (
    <Screen>
      <View style={{ height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable
          onPress={goHome}
          accessibilityRole="button"
          accessibilityLabel="Close"
          hitSlop={8}
          style={{ width: 44, height: 44, marginLeft: -12, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="close" color={c.ink} />
        </Pressable>
        <Txt v="label" color={c.muted}>
          {nightLabel(session.startedAt)} · {clockTime(session.startedAt)}
        </Txt>
        <View style={{ width: 32 }} />
      </View>

      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 112, height: 112, borderRadius: 56, backgroundColor: c.amber, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="check" size={44} color="#1F1A3A" strokeWidth={2.6} />
        </View>
        <Txt v="heading" center style={{ marginTop: 28, fontSize: 30, lineHeight: 36, letterSpacing: -0.9 }} accessibilityRole="header">
          {finished ? `You finished ${info.name}` : `You recited ${info.name} ${sessionRange(session)}`}
        </Txt>
        <Txt v="body" color={c.text2} center style={{ marginTop: 6 }}>
          {rakahs} rak’ah{rakahs === 1 ? '' : 's'}
          {minutes ? ` · ${minutes} minute${minutes === 1 ? '' : 's'}` : ''}
        </Txt>

        <View style={{ marginTop: 36 }}>
          <TickStrip count={info.ayahs} doneSet={new Set(recited)} hinted={new Set(hinted)} colors={{ done: c.lavender, current: c.amber, rest: c.track, hinted: c.coral }} />
        </View>
        <Txt v="label" color={c.text2} center style={{ marginTop: 12 }}>
          {fromMemory} ayah{fromMemory === 1 ? '' : 's'} from memory
          {hints > 0 ? ' · ' : ''}
          {hints > 0 ? (
            <Txt v="label" color={hintColor}>
              {hints} hint{hints === 1 ? '' : 's'}
            </Txt>
          ) : null}
        </Txt>

        {hinted.length > 0 ? (
          <View style={{ marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icon name="revise" size={17} color={c.text2} />
            <Txt v="body" color={c.text2} style={{ fontFamily: F.regular, fontSize: 14, flexShrink: 1 }}>
              Ayah{hinted.length === 1 ? '' : 's'} {listAyahs(hinted)} added to your revise list
            </Txt>
          </View>
        ) : (
          <Txt v="body" color={c.muted} center style={{ marginTop: 18, fontSize: 15 }}>
            No hints needed. Ma sha Allah.
          </Txt>
        )}
      </View>

      <Button label="Done" onPress={goHome} />
      <Pressable
        onPress={() => {
          if (router.canDismiss()) router.dismissAll();
          router.navigate('/together');
        }}
        accessibilityRole="button"
        style={({ pressed }) => ({ marginTop: 6, marginBottom: 4, height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: pressed ? 0.7 : 1 })}
      >
        <Icon name="globe" size={18} color={c.text2} />
        <Txt v="body" color={c.text2} style={{ fontFamily: F.semibold, fontSize: 15 }}>
          See who else is praying now
        </Txt>
      </Pressable>
    </Screen>
  );
}
