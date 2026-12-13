import { ActivityIndicator, Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { F, R } from '../tokens';
import { usePalette } from '../useTheme';
import { Icon, type IconName } from './Icon';
import { Txt } from './Txt';

type Kind = 'primary' | 'secondary' | 'amber' | 'ghost';

type Props = Omit<PressableProps, 'style' | 'children'> & {
  label: string;
  kind?: Kind;
  icon?: IconName;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * Pill buttons from the design: 58 pt tall, fully rounded.
 * primary = ink fill ("Get started"), amber = amber fill ("Continue with Google"),
 * secondary = quiet chip fill, ghost = text only ("I've used it before").
 */
export function Button({ label, kind = 'primary', icon, loading, disabled, style, ...rest }: Props) {
  const c = usePalette();
  const fill = { primary: c.ink, amber: c.amber, secondary: c.chip, ghost: 'transparent' }[kind];
  const fg = { primary: c.onInk, amber: '#1F1A3A', secondary: c.ink, ghost: c.ink }[kind];
  const iconColor = kind === 'primary' ? c.amber : fg;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      disabled={disabled || loading}
      {...rest}
      style={({ pressed }) => [
        {
          height: kind === 'ghost' ? 44 : 58,
          borderRadius: R.pill,
          backgroundColor: fill,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          paddingHorizontal: 24,
          opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
          transform: [{ scale: pressed && kind !== 'ghost' ? 0.985 : 1 }],
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Txt v="h2" color={fg} style={{ fontFamily: kind === 'ghost' ? F.semibold : F.bold, fontSize: kind === 'ghost' ? 15 : 17 }}>
            {label}
          </Txt>
          {icon && <Icon name={icon} size={18} color={iconColor} />}
        </View>
      )}
    </Pressable>
  );
}
