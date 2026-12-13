/**
 * Together: how many people are praying tahajjud right now, the countries
 * they are in glowing on a world map, your private circles under it, and
 * whether you join in. Always dark, like prayer. Looking needs no account; being counted asks for Google sign-in.
 */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../../src/auth/useAuth';
import type { Circle } from '../../../src/circles/api';
import { useCircles } from '../../../src/circles/store';
import { refreshCircles } from '../../../src/circles/sync';
import { surahInfo } from '../../../src/data/surahs';
import { useSettings } from '../../../src/store/settings';
import { groupDigits, hereFromTimeZone, leavePresence, type CountryNow } from '../../../src/together/api';
import { usePrayingNow } from '../../../src/together/usePrayingNow';
import { Button, ListRow, Toggle, Txt } from '../../../src/ui/components';
import { SignInSheet } from '../../../src/ui/SignInSheet';
import { F, GUTTER, night } from '../../../src/ui/tokens';
import { PaletteOverride } from '../../../src/ui/useTheme';
import { WorldMap } from '../../../src/ui/WorldMap';

const c = night;
const TOP_COUNTRIES = 5;

export default function Together() {
  return (
    <PaletteOverride value={night}>
      <TogetherScreen />
    </PaletteOverride>
  );
}

function TogetherScreen() {
  const insets = useSafeAreaInsets();
  const { countries, failed, refresh } = usePrayingNow();
  const signedIn = useAuth((s) => s.profile !== null);
  const showOnMap = useSettings((s) => s.showOnMap);
  const setSettings = useSettings((s) => s.set);
  const [here] = useState(hereFromTimeZone);
  const [asking, setAsking] = useState(false);

  const total = (countries ?? []).reduce((n, x) => n + x.praying, 0);

  const toggleMap = (on: boolean) => {
    if (on && !signedIn) return setAsking(true);
    setSettings({ showOnMap: on });
    if (!on && signedIn) void leavePresence().catch(() => {});
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 18 }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
        <View style={{ paddingHorizontal: GUTTER, alignItems: 'center' }}>
          <Txt v="body" color={c.muted} style={{ fontSize: 15 }}>
            Tonight around the world
          </Txt>
          <Headline countries={countries} failed={failed} total={total} />
        </View>

        <View style={{ marginTop: 18 }}>
          <WorldMap
            lit={countries ?? []}
            mine={here?.code}
            accessibilityLabel={
              total > 0 ? `World map. ${groupDigits(total)} people praying tahajjud now. Their countries glow.` : 'World map.'
            }
          />
        </View>
        <Legend />
        <Circles />

        {failed ? (
          <View style={{ marginTop: 22, paddingHorizontal: GUTTER, alignItems: 'center', gap: 6 }}>
            <Txt v="body" color={c.text2} center>
              Together needs the internet. Your prayer doesn’t.
            </Txt>
            <Button label="Try again" kind="ghost" onPress={refresh} />
          </View>
        ) : (
          <View style={{ marginTop: 14, paddingHorizontal: GUTTER }}>
            {(countries ?? []).filter((x, i) => i < TOP_COUNTRIES || x.code === here?.code).map((x) => (
              <CountryRow key={x.code} country={x} mine={x.code === here?.code} />
            ))}
            {countries && total === 0 && (
              <Txt v="small" color={c.muted} center style={{ marginTop: 12 }}>
                When people pray with Tahajjud Buddy, their countries glow here.
              </Txt>
            )}
          </View>
        )}
      </ScrollView>

      <View style={{ marginHorizontal: GUTTER, paddingTop: 12, paddingBottom: 14, borderTopWidth: 1, borderTopColor: c.divider, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <View style={{ flex: 1 }}>
          <Txt v="body" style={{ fontFamily: F.semibold, fontSize: 16 }}>
            Show me on the map
          </Txt>
          <Txt v="small" color={c.muted} style={{ marginTop: 2, fontFamily: F.regular, fontSize: 12.5 }}>
            {here ? `${here.country} glows while you pray.` : 'Your country glows while you pray.'} Never your name or place.
          </Txt>
        </View>
        <Toggle value={showOnMap && signedIn} onChange={toggleMap} accessibilityLabel="Show me on the map" onColor={c.lavender} knobColor={c.bg} />
      </View>

      <SignInSheet
        visible={asking}
        onClose={() => setAsking(false)}
        onSignedIn={() => setSettings({ showOnMap: true })}
        why="Being counted on the map needs a Google account, so each person is counted once."
      />
    </View>
  );
}

/** The user's private circles, and the two ways into one. */
function Circles() {
  const circles = useCircles((x) => x.circles);
  useFocusEffect(useCallback(() => void refreshCircles(), []));
  return (
    <View style={{ marginTop: 22, marginHorizontal: GUTTER }}>
      <Txt v="label" color={c.muted} style={{ marginBottom: 6 }} accessibilityRole="header">
        Your circles
      </Txt>
      {circles.map((x, i) => (
        <ListRow key={x.id} first={i === 0} title={x.name} subtitle={tonightLine(x)} onPress={() => router.push({ pathname: '/together/[id]', params: { id: x.id } })} chevron />
      ))}
      <ListRow first={circles.length === 0} title="Make a circle" subtitle={circles.length === 0 ? 'Wake for tahajjud with people you know' : undefined} onPress={() => router.push('/circle/new')} chevron />
      <ListRow title="Join with a code" onPress={() => router.push('/circle/join')} chevron />
    </View>
  );
}

function tonightLine(x: Circle): string {
  if (!x.approved) return 'Waiting to be let in';
  if (x.waiting > 0) return `${x.waiting} asking to join`;
  if (x.members < 2) return 'Just you, for now';
  if (x.up === null) return x.someoneUp ? 'Someone is up' : `${x.members} people`;
  return x.up > 0 ? `${x.up} of ${x.members} up tonight` : `${x.members} people`;
}

function Headline({ countries, failed, total }: { countries: CountryNow[] | null; failed: boolean; total: number }) {
  const style = { marginTop: 4, fontSize: 32, lineHeight: 38, letterSpacing: -1 } as const;
  if (failed) {
    return (
      <Txt v="title" color={c.ink} center style={style} accessibilityRole="header">
        Can’t reach Together
      </Txt>
    );
  }
  if (!countries) {
    return (
      <Txt v="title" color={c.ink} center style={style} accessibilityRole="header">
        Looking around…
      </Txt>
    );
  }
  if (total === 0) {
    return (
      <Txt v="title" color={c.ink} center style={style} accessibilityRole="header">
        Quiet right now
      </Txt>
    );
  }
  return (
    <Txt v="title" color={c.ink} center style={style} accessibilityRole="header">
      <Txt v="title" color={c.amber} style={style}>
        {groupDigits(total)}
      </Txt>{' '}
      praying now
    </Txt>
  );
}

function Legend() {
  const item = (color: string, label: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      <Txt v="small" color={c.muted} style={{ fontSize: 12 }}>
        {label}
      </Txt>
    </View>
  );
  return (
    <View style={{ marginTop: 8, flexDirection: 'row', justifyContent: 'center', gap: 18 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {item(c.amber, 'Praying now')}
      {item(c.lavender, 'Your country')}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ height: 10, borderLeftWidth: 1, borderColor: c.muted, borderStyle: 'dashed' }} />
        <Txt v="small" color={c.muted} style={{ fontSize: 12 }}>
          Fajr line
        </Txt>
      </View>
    </View>
  );
}

function CountryRow({ country, mine }: { country: CountryNow; mine: boolean }) {
  const surahs = country.topSurahs.map((n) => surahInfo(n).name).join(' · ');
  return (
    <View
      accessible
      accessibilityLabel={`${country.name}${mine ? ', your country' : ''}. ${groupDigits(country.praying)} praying.${surahs ? ` Most recited: ${surahs}.` : ''}`}
      style={{ minHeight: 48, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderTopWidth: 1, borderTopColor: c.divider }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Txt v="body" numberOfLines={1} style={{ fontFamily: F.semibold, flexShrink: 1 }}>
            {country.name}
          </Txt>
          {mine && (
            <Txt v="small" color={c.lavender} style={{ fontFamily: F.semibold, fontSize: 12 }}>
              Your country
            </Txt>
          )}
        </View>
        {surahs ? (
          <Txt v="small" color={c.muted} numberOfLines={1} style={{ fontFamily: F.regular, fontSize: 12.5 }}>
            {surahs}
          </Txt>
        ) : null}
      </View>
      <Txt v="body" color={c.text2} style={{ fontSize: 15 }}>
        {groupDigits(country.praying)} praying
      </Txt>
    </View>
  );
}
