/**
 * Bottom tabs: Prayer · Journey · Together · Alarm, built with
 * expo-router's headless tabs so the bar matches the design exactly.
 */
import { usePathname } from 'expo-router';
import { TabList, TabSlot, Tabs, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui';
import { Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, Txt, type IconName } from '../../src/ui/components';
import { F, night } from '../../src/ui/tokens';
import { PaletteOverride, usePalette } from '../../src/ui/useTheme';

type TabButtonProps = TabTriggerSlotProps & { icon: IconName; activeIcon?: IconName; label: string };

// The trigger's Slot also passes `ref` and `href`; neither is needed on a Pressable.
function TabButton({ icon, activeIcon, label, isFocused, ref: _ref, href: _href, ...rest }: TabButtonProps) {
  const c = usePalette();
  const color = isFocused ? c.ink : c.muted;
  return (
    <Pressable
      {...rest}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!isFocused }}
      style={{ minWidth: 72, alignItems: 'center', gap: 3, paddingVertical: 6 }}
    >
      <Icon name={isFocused && activeIcon ? activeIcon : icon} size={21} color={color} strokeWidth={isFocused ? 2.1 : 1.8} />
      <Txt v="caption" color={color} style={{ fontFamily: isFocused ? F.semibold : F.regular, fontSize: 10.5 }}>
        {label}
      </Txt>
    </Pressable>
  );
}

export default function TabsLayout() {
  // Together is always dark, so its tab bar is too.
  const dark = usePathname().startsWith('/together');
  return (
    <PaletteOverride value={dark ? night : null}>
      <TabsBody />
    </PaletteOverride>
  );
}

function TabsBody() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <Tabs>
      <TabSlot />
      <TabList
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-around',
          paddingHorizontal: 12,
          paddingTop: 4,
          paddingBottom: Math.max(insets.bottom, 10),
          backgroundColor: c.bg,
          borderTopWidth: 1,
          borderTopColor: c.divider,
        }}
      >
        <TabTrigger name="index" href="/" asChild>
          <TabButton icon="moonOutline" activeIcon="moon" label="Prayer" />
        </TabTrigger>
        <TabTrigger name="journey" href="/journey" asChild>
          <TabButton icon="path" label="Journey" />
        </TabTrigger>
        <TabTrigger name="together" href="/together" asChild>
          <TabButton icon="globe" label="Together" />
        </TabTrigger>
        <TabTrigger name="alarm" href="/alarm" asChild>
          <TabButton icon="alarm" label="Alarm" />
        </TabTrigger>
      </TabList>
    </Tabs>
  );
}
