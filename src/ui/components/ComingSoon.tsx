import { View } from 'react-native';
import { usePalette } from '../useTheme';
import { Icon, type IconName } from './Icon';
import { Screen } from './Screen';
import { Txt } from './Txt';

/** Placeholder for tabs that land in a later phase of the build plan. */
export function ComingSoon({ icon, title, line }: { icon: IconName; title: string; line: string }) {
  const c = usePalette();
  return (
    <Screen edges={['top']}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.chip, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={30} color={c.ink} />
        </View>
        <Txt v="heading" center>
          {title}
        </Txt>
        <Txt v="body" color={c.text2} center style={{ maxWidth: 280 }}>
          {line}
        </Txt>
      </View>
    </Screen>
  );
}
