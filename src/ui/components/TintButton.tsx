import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { F, R } from '../tokens';
import { usePalette } from '../useTheme';
import { Icon, type IconName } from './Icon';
import { Txt } from './Txt';

/** A soft amber wash with amber words: the main action where solid yellow would be too loud. */
export function TintButton({
  label,
  icon,
  onPress,
  disabled,
  height = 56,
  style,
  accessibilityLabel,
}: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  disabled?: boolean;
  height?: number;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const c = usePalette();
  const ink = c.scheme === 'dark' ? c.amber : '#8A4F0F'; // a deeper amber on the light wash, so it stays readable
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        {
          height,
          paddingHorizontal: 24,
          borderRadius: R.pill,
          backgroundColor: c.amberSoft,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          opacity: disabled ? 0.5 : pressed ? 0.75 : 1,
        },
        style,
      ]}
    >
      {icon && <Icon name={icon} size={15} color={ink} />}
      <Txt v="body" color={ink} style={{ fontFamily: F.bold, fontSize: 17 }}>
        {label}
      </Txt>
    </Pressable>
  );
}
