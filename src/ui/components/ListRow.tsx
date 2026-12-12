import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { F } from '../tokens';
import { usePalette } from '../useTheme';
import { Icon, type IconName } from './Icon';
import { Txt } from './Txt';

/**
 * A plain row with a hairline under it: optional leading icon, a title and a
 * quiet second line, and something on the right (a value, a switch, a chevron).
 */
export function ListRow({
  title,
  subtitle,
  icon,
  right,
  onPress,
  chevron,
  first,
  accessibilityLabel,
  accessibilityHint,
}: {
  title: string;
  subtitle?: string;
  icon?: IconName;
  right?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  /** Draw a hairline above too. */
  first?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}) {
  const c = usePalette();
  const body = (
    <>
      {icon && (
        <View style={{ width: 22, alignItems: 'center' }}>
          <Icon name={icon} size={18} color={c.text2} />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt v="body" style={{ fontFamily: F.medium, fontSize: 15 }}>
          {title}
        </Txt>
        {subtitle ? (
          <Txt v="small" color={c.muted} style={{ fontFamily: F.regular, fontSize: 12, lineHeight: 17 }}>
            {subtitle}
          </Txt>
        ) : null}
      </View>
      {right}
      {chevron && <Icon name="chevronRight" size={15} color={c.faint} />}
    </>
  );
  const style = {
    minHeight: subtitle ? 64 : 54,
    paddingVertical: 10,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: c.divider,
    ...(first ? { borderTopWidth: 1, borderTopColor: c.divider } : null),
  };
  if (!onPress) {
    return (
      <View style={style} accessible accessibilityLabel={accessibilityLabel}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (subtitle ? `${title}. ${subtitle}` : title)}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [style, { opacity: pressed ? 0.65 : 1 }]}
    >
      {body}
    </Pressable>
  );
}
