import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { GUTTER } from '../tokens';
import { usePalette } from '../useTheme';

/** Daytime screen frame: themed background, safe areas, 24 pt side padding. */
export function Screen({
  children,
  edges = ['top', 'bottom'],
  padded = true,
  bg,
  style,
}: {
  children: ReactNode;
  edges?: Edge[];
  padded?: boolean;
  /** Override the background (prayer screens pass the night colour). */
  bg?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const c = usePalette();
  return (
    <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: bg ?? c.bg }}>
      <View style={[{ flex: 1, paddingHorizontal: padded ? GUTTER : 0 }, style]}>{children}</View>
    </SafeAreaView>
  );
}
