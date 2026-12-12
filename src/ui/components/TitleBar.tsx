import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { usePalette } from '../useTheme';
import { Icon } from './Icon';
import { Txt } from './Txt';

/** Back chevron, centred title, balanced spacer: for screens pushed on top of a tab. */
export function TitleBar({ title }: { title: string }) {
  const c = usePalette();
  return (
    <View style={{ height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Pressable
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        accessibilityRole="button"
        accessibilityLabel="Back"
        hitSlop={8}
        style={{ width: 44, height: 44, marginLeft: -12, alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon name="chevronLeft" color={c.ink} />
      </Pressable>
      <Txt v="h2" accessibilityRole="header">
        {title}
      </Txt>
      <View style={{ width: 32 }} />
    </View>
  );
}
