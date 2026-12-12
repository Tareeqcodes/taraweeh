import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Image, Pressable, View } from 'react-native';
import { F } from '../tokens';
import { Txt } from './Txt';

/**
 * The redesign's top bar: the app icon and "Tahajjud Buddy" on the left, an
 * optional item on the right (Fajr time, a back button). Long-press the name
 * for the recognition debug screen.
 */
export function AppHeader({ right }: { right?: ReactNode }) {
  return (
    <View style={{ height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Pressable onLongPress={() => router.push('/debug')} delayLongPress={800} accessible={false} style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
        <Image source={require('../../../assets/icon.png')} style={{ width: 26, height: 26, borderRadius: 7 }} accessibilityIgnoresInvertColors />
        <Txt v="body" accessibilityRole="header" style={{ fontFamily: F.semibold, fontSize: 15 }}>
          Tahajjud Buddy
        </Txt>
      </Pressable>
      {right}
    </View>
  );
}
