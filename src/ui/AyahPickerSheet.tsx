/** "Start from ayah": a grid of ayah numbers in a sheet. Picking one closes it. */
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { Sheet, Txt } from './components';
import { F, GUTTER, R } from './tokens';
import { usePalette } from './useTheme';

const COLS = 6;
const GAP = 8;

export function AyahPickerSheet({
  visible,
  onClose,
  ayahs,
  value,
  onChange,
  title = 'Start from ayah',
  item = 'Ayah',
}: {
  visible: boolean;
  onClose: () => void;
  ayahs: number;
  value: number;
  onChange: (ayah: number) => void;
  title?: string;
  /** What each number is, for screen readers. */
  item?: string;
}) {
  const c = usePalette();
  const { width, height } = useWindowDimensions();
  const cell = (Math.min(width, 520) - GUTTER * 2 - GAP * (COLS - 1)) / COLS;
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <ScrollView style={{ maxHeight: height * 0.55 }} contentContainerStyle={{ paddingVertical: 6 }} showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }} accessibilityRole="radiogroup">
          {Array.from({ length: ayahs }, (_, i) => {
            const n = i + 1;
            const on = n === value;
            return (
              <Pressable
                key={n}
                onPress={() => {
                  onChange(n);
                  onClose();
                }}
                accessibilityRole="radio"
                accessibilityLabel={`${item} ${n}`}
                accessibilityState={{ selected: on }}
                style={({ pressed }) => ({
                  width: cell,
                  height: 46,
                  borderRadius: R.md,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: on ? c.ink : c.chip,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Txt v="label" color={on ? c.onInk : c.ink} style={{ fontFamily: F.medium, fontSize: 15 }}>
                  {n}
                </Txt>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </Sheet>
  );
}
