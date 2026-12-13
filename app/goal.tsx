/** The user's goal: how it's going, the ayahs that need strengthening, and changing it. */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { juzOf } from '../src/data/juz';
import { goalProgress, type Goal } from '../src/journey/goal';
import { useRecited } from '../src/journey/recited';
import { useJourney } from '../src/journey/store';
import { useRevision } from '../src/store/revision';
import { continuePoint, useSessions } from '../src/store/sessions';
import { surahInfo } from '../src/data/surahs';
import { AyahPickerSheet } from '../src/ui/AyahPickerSheet';
import { Icon, ListRow, Screen, TitleBar, Txt } from '../src/ui/components';
import { F } from '../src/ui/tokens';
import { usePalette } from '../src/ui/useTheme';

const CHOICES: { kind: Goal['kind']; title: string; line: string }[] = [
  { kind: 'amma', title: 'Juz ’Amma', line: 'The 37 short surahs at the end' },
  { kind: 'juz', title: 'One juz’', line: 'Any of the thirty' },
  { kind: 'surah', title: 'One surah', line: 'The one you are learning' },
  { kind: 'quran', title: 'The whole Quran', line: 'From the juz’ you are on' },
];

export default function GoalScreen() {
  const c = usePalette();
  const { goal, setGoal } = useJourney();
  const recited = useRecited((x) => x.recited);
  const revising = useRevision((x) => x.items.length);
  const sessions = useSessions((x) => x.sessions);
  // Choosing a juz': the goal itself, or where they are in the whole Quran.
  const [pickingFor, setPickingFor] = useState<'juz' | 'quran' | null>(null);
  const progress = goal && goalProgress(goal, recited);
  const here = continuePoint(sessions, (s) => surahInfo(s).ayahs);

  const choose = (kind: Goal['kind']) => {
    if (kind === 'juz' || kind === 'quran') return setPickingFor(kind);
    if (kind === 'surah') return router.push({ pathname: '/surah', params: { goal: '1' } });
    if (goal?.kind !== kind || !progress?.next) setGoal({ kind });
  };

  return (
    <Screen>
      <TitleBar title="Your goal" />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
        {progress && (
          <View style={{ marginTop: 22 }} accessible accessibilityLabel={`${progress.title}, ${progress.label}`}>
            <Txt v="title">{progress.title}</Txt>
            <Txt v="body" color={c.text2} style={{ marginTop: 2 }}>
              {progress.label}
            </Txt>
            <View style={{ marginTop: 14, height: 8, borderRadius: 4, backgroundColor: c.track, overflow: 'hidden' }}>
              <View style={{ width: `${progress.fraction * 100}%`, height: 8, borderRadius: 4, backgroundColor: c.lavender }} />
            </View>
          </View>
        )}
        <View style={{ marginTop: 22 }}>
          <ListRow
            first
            icon="revise"
            title="Ayahs to strengthen"
            subtitle={revising > 0 ? `${revising} where you needed a hint` : 'None right now'}
            onPress={() => router.push('/revise')}
            chevron
          />
        </View>

        <Txt v="label" color={c.muted} style={{ marginTop: 30, marginBottom: 4 }} accessibilityRole="header">
          {goal ? 'Change it' : 'Choose what feels possible'}
        </Txt>
        <View accessibilityRole="radiogroup">
          {CHOICES.map((x) => {
            const on = goal?.kind === x.kind;
            return (
              <Pressable
                key={x.kind}
                onPress={() => choose(x.kind)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${x.title}. ${x.line}`}
                style={({ pressed }) => ({ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderBottomColor: c.divider, opacity: pressed ? 0.7 : 1 })}
              >
                <View style={{ flex: 1 }}>
                  <Txt v="body" style={{ fontFamily: F.medium, fontSize: 15 }}>
                    {on && progress && (x.kind === 'juz' || x.kind === 'surah') ? `${x.title} · ${progress.title}` : x.title}
                  </Txt>
                  <Txt v="small" color={c.muted} style={{ fontFamily: F.regular, fontSize: 12 }}>
                    {x.line}
                  </Txt>
                </View>
                <Icon name={on ? 'check' : 'chevronRight'} size={15} color={on ? c.ink : c.faint} />
              </Pressable>
            );
          })}
        </View>
        <Txt v="small" color={c.muted} style={{ marginTop: 16, fontFamily: F.regular, fontSize: 12.5 }}>
          Counted from the night you choose it. Only you see this.
        </Txt>
      </ScrollView>
      {pickingFor && (
        <AyahPickerSheet
          visible
          title={pickingFor === 'juz' ? 'Which juz’?' : 'Which juz’ are you on?'}
          item="Juz"
          ayahs={30}
          value={goal?.kind === pickingFor ? (goal.number ?? 1) : pickingFor === 'quran' ? 1 : here ? juzOf(here.surah, here.ayah) : 30}
          onChange={(number) => setGoal({ kind: pickingFor, number })}
          onClose={() => setPickingFor(null)}
        />
      )}
    </Screen>
  );
}
