import Svg, { Path } from 'react-native-svg';
import { usePalette } from '../useTheme';

/** The amber crescent of the quiet, centred screens. */
export function Crescent({ width }: { width: number }) {
  const c = usePalette();
  return (
    <Svg width={width} height={(width * 110) / 105} viewBox="0 0 105 110" accessible={false}>
      <Path d="M55 0A55 55 0 1 0 104.4 79A47 47 0 0 1 55 0Z" fill={c.amber} />
    </Svg>
  );
}
