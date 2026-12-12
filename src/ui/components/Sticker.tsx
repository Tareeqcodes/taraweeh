import type { ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { F, R } from '../tokens';
import { usePalette } from '../useTheme';
import { Txt } from './Txt';

/**
 * The playful "sticker" badge: a pill with an ink border and a hard offset
 * shadow, optionally tilted ("Next: ayah 22", "shh… listening").
 */
export function Sticker({
  label,
  bg,
  dot,
  tilt = 0,
  style,
}: {
  label: string;
  bg?: string;
  /** Small coloured dot before the label. */
  dot?: string;
  /** Rotation in degrees. */
  tilt?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const c = usePalette();
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingVertical: 10,
          paddingHorizontal: 14,
          borderRadius: R.pill,
          // Stickers are paper-like: light in both themes, so the ink label always reads.
          backgroundColor: bg ?? '#FFFFFF',
          borderWidth: 1.5,
          borderColor: c.sticker,
          boxShadow: `3px 3px 0px ${c.sticker}`,
          transform: [{ rotate: `${tilt}deg` }],
          alignSelf: 'flex-start',
        },
        style,
      ]}
    >
      {dot && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} />}
      {/* Sticker fills are light in both themes, so the label stays ink. */}
      <Txt v="label" color="#1F1A3A" style={{ fontFamily: F.bold, fontSize: 13 }}>
        {label}
      </Txt>
    </View>
  );
}

/** Quiet rounded chip ("From ayah 20 of 30 ⌄"). Pressable when `onPress` is given. */
export function Chip({
  label,
  onPress,
  right,
  selected,
  style,
  accessibilityLabel,
}: {
  label: string;
  onPress?: () => void;
  right?: ReactNode;
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const c = usePalette();
  const body = (
    <>
      <Txt v="label" color={selected ? '#1F1A3A' : c.ink}>
        {label}
      </Txt>
      {right}
    </>
  );
  const base: ViewStyle = {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: R.pill,
    backgroundColor: selected ? c.amber : c.chip,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'center',
  };
  if (!onPress) return <View style={[base, style]}>{body}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: !!selected }}
      hitSlop={6}
      style={({ pressed }) => [base, { opacity: pressed ? 0.8 : 1 }, style]}
    >
      {body}
    </Pressable>
  );
}
