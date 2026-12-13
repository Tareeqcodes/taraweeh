/**
 * Choose a surah (2026 redesign sheet): search, Memorised / All 114, tonight's
 * surah ticked at the top. Picking one makes it tonight's recitation on Home.
 * Long-press a row to mark or unmark it as memorised.
 */
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, TextInput, View } from 'react-native';
import { SURAHS, type SurahInfo } from '../src/data/surahs';
import { goalProgress } from '../src/journey/goal';
import { useRecited } from '../src/journey/recited';
import { useJourney } from '../src/journey/store';
import { memorisedStatus, useMemorised, type MemorisedStatus } from '../src/store/memorised';
import { continuePoint, useSessions } from '../src/store/sessions';
import { useTonight } from '../src/store/tonight';
import { AyahPickerSheet } from '../src/ui/AyahPickerSheet';
import { Icon, Screen, Txt } from '../src/ui/components';
import { F, R } from '../src/ui/tokens';
import { usePalette } from '../src/ui/useTheme';

const ayahCountOf = (n: number) => SURAHS[n - 1]?.ayahs ?? 0;

/** Lowercase, no accents, no apostrophes or dashes: "an-naba'" matches "naba". */
function fold(s: string) {
  return s
    .normalize('NFKD')
    .replace(/[̀-ًͯ-ٰٟ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9؀-ۿ]/g, '');
}

function meta(s: SurahInfo, status: MemorisedStatus, stoppedAt: number | null) {
  const count = `${s.number} · ${s.ayahs} ayahs`;
  if (stoppedAt !== null) return `${count} · stopped at ${stoppedAt}`;
  if (status.kind === 'full') return `${count} · memorised`;
  if (status.kind === 'partial') return `${count} · ${status.from}–${status.to} memorised`;
  return `${count} · ${s.meaning}`;
}

type Tab = 'memorised' | 'all';

export default function ChooseSurah() {
  const c = usePalette();
  const sessions = useSessions((x) => x.sessions);
  const manual = useMemorised((x) => x.manual);
  const setManual = useMemorised((x) => x.setManual);
  // Opened from Journey's goal, a tap chooses the surah to work towards instead of tonight's.
  const forGoal = useLocalSearchParams<{ goal?: string }>().goal === '1';
  const { goal, setGoal } = useJourney();
  const recited = useRecited((x) => x.recited);
  const progress = goal && !forGoal ? goalProgress(goal, recited) : null;
  const [query, setQuery] = useState('');
  const [picking, setPicking] = useState<SurahInfo | null>(null);
  const tonightAyah = useTonight((x) => x.ayah);

  const cont = continuePoint(sessions, ayahCountOf);
  const tonight = useTonight((x) => x.surah) ?? cont?.surah ?? null;
  const statusOf = useMemo(() => {
    const m = new Map<number, MemorisedStatus>();
    for (const s of SURAHS) m.set(s.number, memorisedStatus(s.number, s.ayahs, sessions, manual));
    return m;
  }, [sessions, manual]);
  const memorisedCount = SURAHS.filter((s) => statusOf.get(s.number)!.kind !== 'none').length;
  const [tab, setTab] = useState<Tab>(memorisedCount > 0 ? 'memorised' : 'all');

  // Plain computation: the React Compiler memoizes it (114 rows is cheap anyway).
  const list = (() => {
    const q = fold(query);
    let items = SURAHS.filter((s) => (tab === 'all' || q ? true : statusOf.get(s.number)!.kind !== 'none'));
    if (q) items = items.filter((s) => String(s.number) === q || fold(s.name).includes(q) || fold(s.arabic).includes(q));
    // Tonight's surah goes first.
    if (tonight && !q) {
      const i = items.findIndex((s) => s.number === tonight);
      const pinned = i >= 0 ? items[i] : SURAHS[tonight - 1];
      items = [pinned, ...items.filter((s) => s.number !== tonight)];
    }
    return items;
  })();

  // Back to Home (opened from a link, there is nothing to go back to).
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const openAny = () => {
    useTonight.getState().chooseAny();
    close();
  };

  // Tapping a surah asks where to start in it, right here: then back to Home.
  // Suggested: tonight's ayah in tonight's surah, else where you stopped in it, else ayah 1.
  const startOf = (s: SurahInfo) => (tonight === s.number ? tonightAyah : cont?.surah === s.number ? cont.ayah : 1);
  const open = (s: SurahInfo) => {
    if (!forGoal) return setPicking(s);
    setGoal({ kind: 'surah', number: s.number });
    close();
  };
  const openGoal = () => {
    if (!progress?.next) return;
    useTonight.getState().choose(progress.next.surah, progress.next.ayah);
    close();
  };
  const pick = (s: SurahInfo, ayah: number) => {
    useTonight.getState().choose(s.number, ayah);
    close();
  };

  const toggleMemorised = (s: SurahInfo) => {
    const isOn = statusOf.get(s.number)!.kind !== 'none';
    setManual(s.number, !isOn);
    void Haptics.selectionAsync();
  };

  return (
    <Screen>
      <View style={{ marginTop: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Txt v="title" style={{ fontFamily: F.semibold, fontSize: 24, lineHeight: 32, letterSpacing: -0.7 }} accessibilityRole="header">
          {forGoal ? 'Which surah?' : 'Choose a surah'}
        </Txt>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Close"
          hitSlop={8}
          style={{ width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: c.divider, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="close" size={16} color={c.ink} />
        </Pressable>
      </View>

      <View
        style={{
          marginTop: 16,
          height: 46,
          borderRadius: 14,
          backgroundColor: c.chip,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          paddingHorizontal: 14,
        }}
      >
        <Icon name="search" size={18} color={c.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search name or number"
          placeholderTextColor={c.muted}
          accessibilityLabel="Search surahs"
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="while-editing"
          returnKeyType="search"
          style={{ flex: 1, fontFamily: F.regular, fontSize: 15, color: c.ink, paddingVertical: 0 }}
        />
      </View>

      <View
        accessibilityRole="tablist"
        style={{ marginTop: 14, flexDirection: 'row', gap: 6, padding: 4, borderRadius: R.pill, backgroundColor: c.chip }}
      >
        {(
          [
            ['memorised', `Memorised · ${memorisedCount}`],
            ['all', `All ${SURAHS.length}`],
          ] as const
        ).map(([key, label]) => {
          const on = tab === key;
          return (
            <Pressable
              key={key}
              onPress={() => setTab(key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={{ flex: 1, height: 34, borderRadius: R.pill, backgroundColor: on ? c.ink : 'transparent', alignItems: 'center', justifyContent: 'center' }}
            >
              <Txt v="label" color={on ? c.onInk : c.text2} style={{ fontFamily: on ? F.semibold : F.regular }}>
                {label}
              </Txt>
            </Pressable>
          );
        })}
      </View>

      <FlatList
        data={list}
        keyExtractor={(s) => String(s.number)}
        style={{ marginTop: 8 }}
        contentContainerStyle={{ paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={14}
        ListHeaderComponent={
          query || forGoal ? undefined : (
            <>
              {progress?.next && (
                <TopRow
                  title={progress.button}
                  subtitle={`${SURAHS[progress.next.surah - 1].name} from ayah ${progress.next.ayah}`}
                  onPress={openGoal}
                />
              )}
              <TopRow title="Any surah" subtitle="The app finds it as you recite" chosen={tonight === 0} onPress={openAny} />
            </>
          )
        }
        ListEmptyComponent={
          <Txt v="body" color={c.muted} center style={{ marginTop: 40 }}>
            {tab === 'memorised' && !query
              ? 'Surahs you recite show up here. Long-press any surah in All to mark it.'
              : 'No surah matches that.'}
          </Txt>
        }
        renderItem={({ item: s }) => {
          const chosen = tonight === s.number;
          const status = statusOf.get(s.number)!;
          const m = meta(s, status, cont?.surah === s.number && !query ? cont.ayah - 1 : null);
          const isMemorised = status.kind !== 'none';
          return (
            <Pressable
              onPress={() => open(s)}
              onLongPress={() => toggleMemorised(s)}
              accessibilityRole="button"
              accessibilityLabel={`${s.name}, ${m}${chosen ? ', tonight’s surah' : ''}`}
              accessibilityHint="Then choose the ayah to start from. Long-press to mark or unmark as memorised"
              accessibilityState={{ selected: chosen }}
              accessibilityActions={[{ name: 'longpress', label: isMemorised ? 'Unmark memorised' : 'Mark memorised' }]}
              onAccessibilityAction={(e) => e.nativeEvent.actionName === 'longpress' && toggleMemorised(s)}
              style={({ pressed }) => ({
                height: 64,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                borderBottomWidth: 1,
                borderBottomColor: c.divider,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt v="body" numberOfLines={1} style={{ fontFamily: F.medium, fontSize: 15 }}>
                  {s.name}
                </Txt>
                <Txt v="small" color={c.muted} numberOfLines={1} style={{ fontFamily: F.regular, fontSize: 12 }}>
                  {m}
                </Txt>
              </View>
              <Txt v="arabic" color={c.text2} style={{ fontFamily: F.arabic, fontSize: 22, lineHeight: 34 }}>
                {s.arabic}
              </Txt>
              <Icon name={chosen ? 'check' : 'chevronRight'} size={15} color={chosen ? c.ink : c.faint} />
            </Pressable>
          );
        }}
      />
      {picking && (
        <AyahPickerSheet
          visible
          title={`${picking.name} · start from ayah`}
          ayahs={picking.ayahs}
          value={startOf(picking)}
          onChange={(a) => pick(picking, a)}
          onClose={() => setPicking(null)}
        />
      )}
    </Screen>
  );
}

/** The rows above the list: go on with the goal, or let the app find the surah. */
function TopRow({ title, subtitle, chosen, onPress }: { title: string; subtitle: string; chosen?: boolean; onPress: () => void }) {
  const c = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${subtitle}${chosen ? ', chosen' : ''}`}
      accessibilityState={{ selected: !!chosen }}
      style={({ pressed }) => ({ height: 64, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderBottomColor: c.divider, opacity: pressed ? 0.7 : 1 })}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt v="body" numberOfLines={1} style={{ fontFamily: F.medium, fontSize: 15 }}>
          {title}
        </Txt>
        <Txt v="small" color={c.muted} numberOfLines={1} style={{ fontFamily: F.regular, fontSize: 12 }}>
          {subtitle}
        </Txt>
      </View>
      <Icon name={chosen ? 'check' : 'chevronRight'} size={15} color={chosen ? c.ink : c.faint} />
    </Pressable>
  );
}
