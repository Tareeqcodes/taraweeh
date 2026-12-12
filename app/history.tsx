/**
 * History tab (design screen 15): nights this week, the ayahs you most often
 * forget, and recent nights. The week uses filled dots only (no rings).
 */
import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { surahInfo } from '../src/data/surahs';
import { durationMinutes, hintCount, nightLabel, oftenForgotten, sessionRange, weekNights } from '../src/store/history';
import { useSessions } from '../src/store/sessions';
import { useTonight } from '../src/store/tonight';
import { Icon, ListRow, Screen, Txt, TitleBar } from '../src/ui/components';
import { useRevision } from '../src/store/revision';
import { F } from '../src/ui/tokens';
import { usePalette } from '../src/ui/useTheme';

export default function History() {
  const revising = useRevision((x) => x.items.length);
  const c = usePalette();
  const sessions = useSessions((x) => x.sessions);
  const week = weekNights(sessions);
  const forgotten = oftenForgotten(sessions);
  const recent = sessions.slice(0, 10);

  return (
    <Screen>
      <TitleBar title="Your nights" />
      {revising > 0 && (
        <ListRow
          first
          icon="revise"
          title="Ayahs to revise"
          subtitle={`${revising} ayah${revising === 1 ? '' : 's'} where you needed a hint`}
          onPress={() => router.push('/revise')}
          chevron
        />
      )}

      {sessions.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingBottom: 40 }}>
          <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.chip, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="moon" size={30} color={c.ink} />
          </View>
          <Txt v="heading" center>
            Your nights show here
          </Txt>
          <Txt v="body" color={c.text2} center style={{ maxWidth: 280 }}>
            After each tahajjud you’ll see what you recited and where you needed help.
          </Txt>
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
          <View style={{ marginTop: 18, alignItems: 'center' }}>
            <Txt v="display">
              {week.count} night{week.count === 1 ? '' : 's'}
            </Txt>
            <Txt v="body" color={c.muted} style={{ marginTop: 2, fontSize: 15 }}>
              of tahajjud this week
            </Txt>
          </View>

          <View style={{ marginTop: 18, flexDirection: 'row', justifyContent: 'center', gap: 14 }} accessibilityLabel={`${week.count} of the last 7 nights`}>
            {week.days.map((d) => (
              <View key={d.dayStart} style={{ alignItems: 'center', gap: 6 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Txt v="caption" color={d.today ? c.ink : c.muted} style={{ fontSize: 12 }}>
                  {d.label}
                </Txt>
                <View
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    backgroundColor: d.prayed ? (d.today ? c.amber : c.lavender) : c.chip,
                  }}
                />
              </View>
            ))}
          </View>

          {forgotten.length > 0 && (
            <>
              <SectionLabel>Often forgotten</SectionLabel>
              {forgotten.map((f) => (
                <Row
                  key={`${f.surah}:${f.ayah}`}
                  title={`${surahInfo(f.surah).name} · ayah ${f.ayah}`}
                  right={`${f.times} time${f.times === 1 ? '' : 's'}`}
                  onPress={() => {
                    // Make it tonight's recitation and go back to the Prayer tab.
                    useTonight.getState().choose(f.surah, f.ayah);
                    if (router.canDismiss()) router.dismissAll();
                    router.navigate('/');
                  }}
                  hint="Practise from this ayah"
                />
              ))}
            </>
          )}

          <SectionLabel>Recent nights</SectionLabel>
          {recent.map((s) => {
            const mins = durationMinutes(s);
            const hints = hintCount(s);
            return (
              <Row
                key={s.id}
                title={`${surahInfo(s.surah).name} ${sessionRange(s)}`}
                subtitle={`${nightLabel(s.startedAt)}${mins ? ` · ${mins} min` : ''}`}
                right={hints === 0 ? 'No hints' : `${hints} hint${hints === 1 ? '' : 's'}`}
                onPress={() => router.push({ pathname: '/night', params: { id: s.id } })}
                tall
              />
            );
          })}
        </ScrollView>
      )}
    </Screen>
  );
}

function SectionLabel({ children }: { children: string }) {
  const c = usePalette();
  return (
    <Txt v="label" color={c.muted} style={{ marginTop: 28, marginBottom: 4 }} accessibilityRole="header">
      {children}
    </Txt>
  );
}

function Row({
  title,
  subtitle,
  right,
  onPress,
  tall,
  hint,
}: {
  title: string;
  subtitle?: string;
  right: string;
  onPress: () => void;
  tall?: boolean;
  hint?: string;
}) {
  const c = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, subtitle, right].filter(Boolean).join(', ')}
      accessibilityHint={hint}
      style={({ pressed }) => ({
        height: tall ? 56 : 50,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottomWidth: 1,
        borderBottomColor: c.divider,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View style={{ flexShrink: 1 }}>
        <Txt v="body" numberOfLines={1} style={{ fontFamily: F.semibold }}>
          {title}
        </Txt>
        {subtitle ? (
          <Txt v="small" color={c.muted} style={{ fontFamily: F.regular }}>
            {subtitle}
          </Txt>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Txt v="label" color={c.muted} style={{ fontFamily: F.medium }}>
          {right}
        </Txt>
        <Icon name="chevronRight" size={14} color={c.faint} />
      </View>
    </Pressable>
  );
}
