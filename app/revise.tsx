/**
 * Revise tab (not in the design; built in its style, build plan D7).
 * The ayahs you chose to revise: listen to each, practise from it, tick it off.
 * When the list is empty, suggest the ayahs you most often forget.
 */
import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { useAyahPlayer } from '../src/audio/useAyahPlayer';
import { surahInfo } from '../src/data/surahs';
import { nightLabel, oftenForgotten } from '../src/store/history';
import { useRevision } from '../src/store/revision';
import { useSessions } from '../src/store/sessions';
import { useTonight } from '../src/store/tonight';
import { useSettings } from '../src/store/settings';
import { Chip, Icon, Screen, Txt, TitleBar } from '../src/ui/components';
import { R } from '../src/ui/tokens';
import { usePalette } from '../src/ui/useTheme';

export default function Revise() {
  const c = usePalette();
  const items = useRevision((x) => x.items);
  const add = useRevision((x) => x.add);
  const remove = useRevision((x) => x.remove);
  const sessions = useSessions((x) => x.sessions);
  const reciter = useSettings((x) => x.reciter);
  const player = useAyahPlayer(reciter);

  // How often each ayah needed a hint, from history (more accurate than add-count).
  const times = new Map(oftenForgotten(sessions, Infinity).map((f) => [`${f.surah}:${f.ayah}`, f.times]));
  const sorted = [...items].sort((a, b) => a.surah - b.surah || a.ayah - b.ayah);
  const suggestions = oftenForgotten(sessions, 5).filter((f) => !items.some((i) => i.surah === f.surah && i.ayah === f.ayah));

  return (
    <Screen>
      <TitleBar title="Ayahs to revise" />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24, flexGrow: 1 }}>
        {sorted.length > 0 ? (
          <View style={{ marginTop: 18, alignItems: 'center' }}>
            <Txt v="display">
              {sorted.length} ayah{sorted.length === 1 ? '' : 's'}
            </Txt>
            <Txt v="body" color={c.muted} style={{ marginTop: 2, fontSize: 15 }}>
              to strengthen before tonight
            </Txt>
          </View>
        ) : (
          <View style={{ alignItems: 'center', gap: 14, paddingTop: 60, paddingBottom: 12 }}>
            <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.chip, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="revise" size={30} color={c.ink} />
            </View>
            <Txt v="heading" center>
              Nothing to revise
            </Txt>
            <Txt v="body" color={c.text2} center style={{ maxWidth: 290 }}>
              Ayahs you needed help with in prayer can be added here from the summary.
            </Txt>
          </View>
        )}

        <View style={{ marginTop: 22, gap: 10 }}>
          {sorted.map((it) => {
            const key = `${it.surah}:${it.ayah}`;
            const name = surahInfo(it.surah).name;
            const n = times.get(key) ?? it.hintCount;
            const available = player.isAvailable(it.surah, it.ayah);
            const isPlaying = player.playing === key;
            return (
              <Pressable
                key={key}
                onPress={() => {
                    // Make it tonight's recitation and go back to the Prayer tab.
                    useTonight.getState().choose(it.surah, it.ayah);
                    if (router.canDismiss()) router.dismissAll();
                    router.navigate('/');
                  }}
                accessibilityRole="button"
                accessibilityLabel={`${name}, ayah ${it.ayah}. Forgotten ${n} time${n === 1 ? '' : 's'}.`}
                accessibilityHint="Practise from this ayah"
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  padding: 12,
                  borderRadius: R.lg,
                  backgroundColor: c.surface,
                  borderWidth: 1.5,
                  borderColor: c.border,
                  opacity: pressed ? 0.85 : 1,
                })}
              >
                <Pressable
                  onPress={() => void player.toggle(it.surah, it.ayah)}
                  disabled={!available}
                  accessibilityRole="button"
                  accessibilityLabel={isPlaying ? 'Stop' : `Listen to ayah ${it.ayah}`}
                  accessibilityHint={available ? undefined : 'Download this surah from Start to listen'}
                  hitSlop={6}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: available ? c.amber : c.chip,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {isPlaying ? (
                    <View style={{ width: 14, height: 14, borderRadius: 3, backgroundColor: '#1F1A3A' }} />
                  ) : (
                    <Icon name="play" size={20} color={available ? '#1F1A3A' : c.faint} />
                  )}
                </Pressable>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt v="h2" numberOfLines={1} style={{ fontSize: 16 }}>
                    {name} · ayah {it.ayah}
                  </Txt>
                  <Txt v="small" color={c.muted} numberOfLines={1}>
                    Forgotten {n} time{n === 1 ? '' : 's'} · added {nightLabel(it.addedAt).toLowerCase()}
                  </Txt>
                </View>
                <Pressable
                  onPress={() => {
                    if (isPlaying) player.stop();
                    remove(it.surah, it.ayah);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Done revising ${name} ayah ${it.ayah}`}
                  hitSlop={8}
                  style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.successBg, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Icon name="check" size={16} color={c.successFg} />
                </Pressable>
              </Pressable>
            );
          })}
        </View>

        {suggestions.length > 0 && (
          <View style={{ marginTop: 28 }}>
            <Txt v="label" color={c.muted} accessibilityRole="header">
              Often forgotten
            </Txt>
            <View style={{ marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {suggestions.map((f) => (
                <Chip
                  key={`${f.surah}:${f.ayah}`}
                  label={`+ ${surahInfo(f.surah).name} ${f.ayah}`}
                  onPress={() => add(f.surah, f.ayah)}
                  accessibilityLabel={`Add ${surahInfo(f.surah).name} ayah ${f.ayah} to revise`}
                  style={{ alignSelf: 'flex-start' }}
                />
              ))}
            </View>
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
