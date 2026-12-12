import { View } from 'react-native';
import { F } from '../tokens';
import { usePalette } from '../useTheme';
import { Txt } from './Txt';

/** "● Tahajjud Buddy" wordmark. A plain amber dot: no rings. */
export function Brand() {
  const c = usePalette();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }} accessibilityRole="header">
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.amber }} />
      <Txt v="h2" style={{ fontFamily: F.extrabold, letterSpacing: -0.4 }}>
        Tahajjud Buddy
      </Txt>
    </View>
  );
}
