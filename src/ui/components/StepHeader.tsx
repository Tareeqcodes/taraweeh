import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { usePalette } from '../useTheme';
import { Icon } from './Icon';
import { Txt } from './Txt';

/** Round back button, an optional centred mono label, balanced spacer. */
export function StepHeader({ label, onBack }: { label?: string; onBack?: () => void }) {
  const c = usePalette();
  return (
    <View style={{ height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Pressable
        onPress={onBack ?? (() => router.back())}
        accessibilityRole="button"
        accessibilityLabel="Back"
        hitSlop={6}
        style={({ pressed }) => ({
          width: 44,
          height: 44,
          borderRadius: 22,
          borderWidth: 1.5,
          borderColor: c.border,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Icon name="chevronLeft" color={c.ink} />
      </Pressable>
      {label ? (
        <Txt v="mono" color={c.muted}>
          {label}
        </Txt>
      ) : null}
      <View style={{ width: 44 }} />
    </View>
  );
}
