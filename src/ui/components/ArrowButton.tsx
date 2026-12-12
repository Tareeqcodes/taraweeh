import { ActivityIndicator, Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { F } from '../tokens';
import { usePalette } from '../useTheme';
import { Icon, type IconName } from './Icon';
import { Txt } from './Txt';

type Props = Omit<PressableProps, 'style' | 'children'> & {
  label: string;
  icon?: IconName;
  /** 'light' is the pale pill on the dark alarm screen. */
  tone?: 'ink' | 'light';
  loading?: boolean;
  height?: number;
  style?: StyleProp<ViewStyle>;
};

/**
 * The redesign's main button: a dark pill, label on the left, an amber circle
 * with an arrow on the right ("Begin prayer", "Continue").
 */
export function ArrowButton({ label, icon = 'arrowRight', tone = 'ink', loading, disabled, height = 58, style, ...rest }: Props) {
  const c = usePalette();
  const bg = tone === 'light' ? '#F4EFFF' : c.ink;
  const fg = tone === 'light' ? '#1F1A3A' : c.onInk;
  const dot = height - 16;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      disabled={disabled || loading}
      {...rest}
      style={({ pressed }) => [
        {
          height,
          borderRadius: 999,
          backgroundColor: bg,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingLeft: 24,
          paddingRight: 8,
          opacity: disabled ? 0.45 : pressed ? 0.88 : 1,
          transform: [{ scale: pressed ? 0.99 : 1 }],
        },
        style,
      ]}
    >
      <Txt v="body" color={fg} style={{ fontFamily: tone === 'light' ? F.semibold : F.medium, fontSize: tone === 'light' ? 18 : 17 }}>
        {label}
      </Txt>
      <View style={{ width: dot, height: dot, borderRadius: dot / 2, backgroundColor: c.amber, alignItems: 'center', justifyContent: 'center' }}>
        {loading ? <ActivityIndicator color="#1F1A3A" /> : <Icon name={icon} size={18} color="#1F1A3A" />}
      </View>
    </Pressable>
  );
}
