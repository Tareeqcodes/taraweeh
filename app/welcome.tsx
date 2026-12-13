/**
 * Onboarding 1 (2026 redesign): an invitation to the night. Al-Muzzammil 73:2
 * under the arched illustration, then Begin.
 */
import { router } from 'expo-router';
import * as Network from 'expo-network';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { MODEL_MB } from '../src/asr/modelAssets';
import { agreeToModelDownload, useModelDownload } from '../src/asr/modelDownload';
import { AppHeader, ArrowButton, Screen, Txt } from '../src/ui/components';
import { F } from '../src/ui/tokens';
import { usePalette } from '../src/ui/useTheme';

export default function Welcome() {
  const c = usePalette();
  const haveModel = useModelDownload((x) => x.phase === 'ready');
  const mobileData = Network.useNetworkState().type === Network.NetworkStateType.CELLULAR;
  const begin = (wifiOnly: boolean) => {
    // Downloads quietly while they set up; nothing waits for it here.
    if (!haveModel) void agreeToModelDownload({ wifiOnly });
    router.push('/onboarding');
  };
  return (
    <Screen>
      <AppHeader />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 16, alignItems: 'center' }}>
        {/* Arched like a window; the illustration carries no rings. */}
        <View
          style={{
            marginTop: 14,
            width: '100%',
            aspectRatio: 334 / 269,
            borderTopLeftRadius: 170,
            borderTopRightRadius: 170,
            borderBottomLeftRadius: 24,
            borderBottomRightRadius: 24,
            overflow: 'hidden',
            backgroundColor: c.chip,
          }}
        >
          <Image
            source={require('../assets/images/night-prayer.jpg')}
            style={{ width: '100%', height: '100%' }}
            resizeMode="cover"
            accessibilityLabel="A quiet moment of worship beside a moonlit window"
            accessibilityIgnoresInvertColors
          />
        </View>

        <Txt v="eyebrow" color={c.muted} style={{ marginTop: 30, letterSpacing: 1.5 }}>
          An invitation to the night
        </Txt>
        <Txt v="arabic" center style={{ marginTop: 8, fontFamily: F.arabic, fontSize: 34, lineHeight: 62 }} accessibilityLanguage="ar">
          قُمِ اللَّيْلَ إِلَّا قَلِيلًا
        </Txt>
        <Txt v="body" center style={{ marginTop: 2, fontFamily: F.regular, fontSize: 18, lineHeight: 26 }}>
          “Stand in prayer at night,{'\n'}except a little.”
        </Txt>
        <Txt v="small" color={c.muted} style={{ marginTop: 10, fontFamily: F.regular, fontSize: 11, letterSpacing: 0.6 }}>
          Al-Muzzammil · 73:2
        </Txt>
        <Txt v="body" color={c.text2} center style={{ marginTop: 24, fontFamily: F.regular, fontSize: 14, lineHeight: 22 }}>
          A little time for tahajjud.{'\n'}A moment between you and Allah.
        </Txt>
      </ScrollView>

      <View style={{ paddingBottom: 12, paddingTop: 8 }}>
        <ArrowButton label="Begin" height={60} onPress={() => begin(false)} />
        {!haveModel && (
          <View style={{ marginTop: 12, flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', columnGap: 6 }}>
            <Txt v="small" color={c.muted} style={{ fontFamily: F.regular, fontSize: 12 }}>
              Includes a {MODEL_MB} MB download{mobileData ? ' on mobile data.' : ', so it works offline.'}
            </Txt>
            {mobileData && (
              <Pressable onPress={() => begin(true)} accessibilityRole="button" accessibilityHint="Begin now and download later, on Wi-Fi" hitSlop={12}>
                <Txt v="small" style={{ fontFamily: F.semibold, fontSize: 12 }}>
                  Wait for Wi-Fi
                </Txt>
              </Pressable>
            )}
          </View>
        )}
      </View>
    </Screen>
  );
}
