/**
 * The Together map: the world as a grid of dots. Countries where people are
 * praying glow amber as a whole, brighter with more people, so no one's place
 * is ever pointed at. The user's own country is a soft lavender until it
 * glows. A dashed line marks Fajr. No pulsing.
 *
 * Dots west of the Fajr line, where it is still night, are a shade lighter
 * than those where Fajr has already come. The whole world is ~830 pt wide, so
 * it scrolls sideways and opens centred on the user's country.
 */
import { useMemo, useRef } from 'react';
import { ScrollView, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { DOT_STEP, LAND_ROWS } from '../data/worldDots';
import { countryCentreX, countryLights, FAJR_SOLAR_HOUR, fajrLongitude, glowLevel, lngAt, MAP_H, MAP_W, NIGHT_FROM_SOLAR_HOUR, project, wrapHour } from '../together/geo';
import { hasSvg } from './optionalNative';

const NIGHT_DOT = '#4A4380';
const DAY_DOT = '#37316A';
const GLOW = '#FFB86B';
const MINE = '#B7A9FF';
const DOT_R = 1.7;

/** One SVG path drawing many small circles: far lighter than ~1,500 <Circle> views. */
function dotsPath(points: { x: number; y: number }[], r: number) {
  let d = '';
  for (const { x, y } of points) d += `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  return d;
}

type Props = {
  /** Countries where people are praying now. */
  lit: { code: string; praying: number }[];
  /** The user's country (ISO code): gently highlighted, and where the map opens. */
  mine?: string | null;
  now?: Date;
  accessibilityLabel: string;
};

export function WorldMap({ lit, mine, now, accessibilityLabel }: Props) {
  const { width } = useWindowDimensions();
  const scroll = useRef<ScrollViewInstance>(null);
  const minute = Math.floor((now ?? new Date()).getTime() / 60_000);

  const { nightD, dayD, fajrX } = useMemo(() => {
    const at = new Date(minute * 60_000);
    const utcHours = at.getUTCHours() + at.getUTCMinutes() / 60;
    const night: { x: number; y: number }[] = [];
    const dayside: { x: number; y: number }[] = [];
    LAND_ROWS.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        if (row[i] !== '1') continue;
        const pt = { x: 3 + DOT_STEP * i, y: 3 + DOT_STEP * j };
        const solar = wrapHour(utcHours + lngAt(pt.x) / 15);
        (solar >= NIGHT_FROM_SOLAR_HOUR || solar < FAJR_SOLAR_HOUR ? night : dayside).push(pt);
      }
    });
    return { nightD: dotsPath(night, DOT_R), dayD: dotsPath(dayside, DOT_R), fajrX: project(0, fajrLongitude(at)).x };
  }, [minute]);

  const centre = mine ? countryCentreX(mine) : null;
  const scrollToMine = () => {
    if (centre === null) return;
    scroll.current?.scrollTo({ x: Math.max(0, Math.min(MAP_W - width, centre - width / 2)), animated: false });
  };

  if (!hasSvg()) return <View style={{ height: MAP_H }} accessibilityLabel={accessibilityLabel} />;
  // Loaded lazily: importing react-native-svg throws when its native module is missing.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { default: Svg, Path, Line } = require('react-native-svg') as typeof import('react-native-svg');

  const own = mine && !lit.some((x) => x.code === mine) ? countryLights(mine) : null;

  return (
    <ScrollView
      ref={scroll}
      horizontal
      showsHorizontalScrollIndicator={false}
      onContentSizeChange={scrollToMine}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      <Svg width={MAP_W} height={MAP_H}>
        <Path d={nightD} fill={NIGHT_DOT} />
        <Path d={dayD} fill={DAY_DOT} />
        <Line x1={fajrX} y1={0} x2={fajrX} y2={MAP_H} stroke="rgba(244,239,255,0.22)" strokeWidth={1} strokeDasharray="3 4" />
        {own && <Path d={dotsPath(own.dots, own.tiny ? 2.6 : 2)} fill={MINE} opacity={0.75} />}
        {lit.map(({ code, praying }) => {
          const { dots, tiny } = countryLights(code);
          const level = glowLevel(praying);
          return [
            // Wide faint dots that run into each other: the glow.
            <Path key={`${code}-far`} d={dotsPath(dots, tiny ? 8 : 6.5)} fill={GLOW} opacity={0.12 * level} />,
            <Path key={`${code}-near`} d={dotsPath(dots, tiny ? 5 : 4)} fill={GLOW} opacity={0.22 * level} />,
            <Path key={code} d={dotsPath(dots, tiny ? 2.8 : 2.2)} fill={GLOW} opacity={level} />,
          ];
        })}
      </Svg>
    </ScrollView>
  );
}
