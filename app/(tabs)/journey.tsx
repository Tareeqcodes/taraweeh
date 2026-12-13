/**
 * Journey: the month's nights as circles (Ramadan, or the calendar month the
 * rest of the year), what the user is working towards, and a way straight
 * back into it. Private: everything here stays on the phone.
 */
import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { goalProgress } from '../../src/journey/goal';
import { monthOf, type NightCell } from '../../src/journey/month';
import { askEid, ramadanNight } from '../../src/journey/ramadan';
import { useRecited } from '../../src/journey/recited';
import { useFirstFastQuestion, useJourney, useTonightNumber } from '../../src/journey/store';
import { nightOfTime } from '../../src/store/encouragement';
import { useSessions } from '../../src/store/sessions';
import { useTonight } from '../../src/store/tonight';
import { Icon, ListRow, PageTitle, Screen, TintButton, Txt } from '../../src/ui/components';
import { F } from '../../src/ui/tokens';
import { usePalette } from '../../src/ui/useTheme';

export default function Journey() {
  const c = usePalette();
  const tonight = useTonightNumber();
  const { goal, ramadans, setNights } = useJourney();
  const sessions = useSessions((x) => x.sessions);
  const saved = useSessions((x) => x.nights);
  const recited = useRecited((x) => x.recited);
  const firstFast = useFirstFastQuestion();

  const month = monthOf(tonight, [...saved, ...sessions.map((s) => nightOfTime(s.startedAt))], ramadans);
  const ramadan = ramadanNight(tonight, ramadans);
  const progress = goal && goalProgress(goal, recited);

  const open = (night: number) => {
    const of = sessions.filter((s) => nightOfTime(s.startedAt) === night);
    if (of.length === 1) router.push({ pathname: '/night', params: { id: of[0].id } });
    else router.push('/history');
  };
  const goOn = () => {
    if (!progress?.next) return router.push('/goal');
    useTonight.getState().choose(progress.next.surah, progress.next.ayah);
    router.navigate('/');
  };

  return (
    <Screen edges={['top']}>
      <View style={{ height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Txt v="label" color={c.muted}>
          Journey
        </Txt>
        <Pressable onPress={() => router.push('/history')} accessibilityRole="button" hitSlop={12} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
          <Txt v="label" color={c.muted}>
            All nights
          </Txt>
        </Pressable>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, paddingBottom: 18 }}>
        <PageTitle>{month.title}</PageTitle>
        <Txt v="body" color={c.text2} style={{ marginTop: 4, fontSize: 15 }}>
          {month.line}
        </Txt>

        <View style={{ marginTop: 30, flexDirection: 'row', flexWrap: 'wrap', rowGap: 16 }}>
          {month.cells.map((x) => (
            <View key={x.n} style={{ width: `${100 / 6}%`, alignItems: 'center' }}>
              <NightCircle cell={x} onPress={x.prayed ? () => open(x.night) : undefined} />
            </View>
          ))}
        </View>

        <View style={{ marginTop: 18, flexDirection: 'row', justifyContent: 'center', gap: 16 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Key dot={{ backgroundColor: c.amber }} label="Prayed" />
          {month.ramadan && <Key dot={{ borderWidth: 1.5, borderColor: c.lavender }} label="Last ten · odd nights" />}
        </View>

        <View style={{ marginTop: 28 }}>
          {firstFast && <ListRow first title="Ramadan is close" subtitle="When is your first fast?" onPress={() => router.push('/ramadan')} chevron />}
          {ramadan && askEid(ramadan) && (
            <View style={{ paddingVertical: 14, borderTopWidth: 1, borderTopColor: c.divider, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Txt v="body" style={{ flex: 1, fontFamily: F.semibold }}>
                Is tomorrow Eid?
              </Txt>
              <Answer label="Yes" onPress={() => setNights(ramadan.year, 29)} />
              <Answer label="One more fast" onPress={() => setNights(ramadan.year, 30)} />
            </View>
          )}
          <Pressable
            onPress={() => router.push('/goal')}
            accessibilityRole="button"
            accessibilityLabel={progress ? `${progress.title}, ${progress.label}. Your goal` : 'Choose a goal'}
            style={({ pressed }) => ({
              paddingVertical: 16,
              borderTopWidth: 1,
              borderBottomWidth: 1,
              borderColor: c.divider,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 14,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                <Txt v="body" style={{ fontFamily: F.semibold }}>
                  {progress?.title ?? 'Choose a goal'}
                </Txt>
                {progress && (
                  <Txt v="body" color={c.muted} style={{ fontSize: 14 }}>
                    {progress.label}
                  </Txt>
                )}
              </View>
              {progress ? (
                <View style={{ marginTop: 10, height: 6, borderRadius: 3, backgroundColor: c.track, overflow: 'hidden' }}>
                  <View style={{ width: `${progress.fraction * 100}%`, height: 6, borderRadius: 3, backgroundColor: c.lavender }} />
                </View>
              ) : (
                <Txt v="small" color={c.muted} style={{ marginTop: 2, fontFamily: F.regular }}>
                  Juz ’Amma, one juz’, a surah, or the whole Quran
                </Txt>
              )}
            </View>
            <Icon name="chevronRight" size={16} color={c.muted} />
          </Pressable>
        </View>

        <View style={{ flex: 1, minHeight: 24 }} />
        {progress && <TintButton icon={progress.next ? 'play' : undefined} label={progress.next ? progress.button : 'Choose your next goal'} onPress={goOn} />}
      </ScrollView>
    </Screen>
  );
}

const SIZE = 40;

function NightCircle({ cell, onPress }: { cell: NightCell; onPress?: () => void }) {
  const c = usePalette();
  const dark = c.scheme === 'dark';
  const { state, prayed, ring, n } = cell;
  const fill = prayed ? c.amber : state === 'future' ? (dark ? c.surface : c.chip) : 'transparent';
  const edge = prayed || state === 'future' ? undefined : state === 'tonight' ? c.amber : dark ? 'rgba(244,239,255,0.16)' : c.track;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessible
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`Night ${n}${state === 'tonight' ? ', tonight' : ''}${prayed ? ', prayed' : ''}${ring ? ', an odd night of the last ten' : ''}`}
      style={{ width: SIZE + 10, height: SIZE, alignItems: 'center', justifyContent: 'center' }}
    >
      {(state === 'tonight' || ring) && (
        <View
          style={{
            position: 'absolute',
            width: SIZE + 10,
            height: SIZE + 10,
            borderRadius: SIZE,
            ...(state === 'tonight' ? { backgroundColor: 'rgba(255,184,107,0.2)' } : null),
            ...(ring ? { borderWidth: 1.5, borderColor: dark ? 'rgba(183,169,255,0.55)' : c.lavender } : null),
          }}
        />
      )}
      <View
        style={{
          width: SIZE,
          height: SIZE,
          borderRadius: SIZE / 2,
          // Opaque behind "tonight, not prayed yet", so the halo stays a halo.
          backgroundColor: state === 'tonight' && !prayed ? c.bg : fill,
          opacity: prayed && state !== 'tonight' ? 0.88 : 1,
          borderWidth: edge ? 1.5 : 0,
          borderColor: edge,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Txt v="small" maxFontSizeMultiplier={1.2} color={prayed ? '#16132B' : state === 'tonight' ? c.ink : state === 'future' ? c.faint : c.muted} style={{ fontFamily: F.bold }}>
          {n}
        </Txt>
      </View>
    </Pressable>
  );
}

function Key({ dot, label }: { dot: object; label: string }) {
  const c = usePalette();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={[{ width: 10, height: 10, borderRadius: 5 }, dot]} />
      <Txt v="small" color={c.muted} style={{ fontSize: 12 }}>
        {label}
      </Txt>
    </View>
  );
}

function Answer({ label, onPress }: { label: string; onPress: () => void }) {
  const c = usePalette();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ height: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: c.chip, justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
      <Txt v="label">{label}</Txt>
    </Pressable>
  );
}
