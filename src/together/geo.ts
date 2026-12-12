/** Geometry of the Together map: which dots a country lights, and where Fajr is now. */
import { COUNTRY_DOTS } from '../data/countryDots';
import { countryPoint } from '../data/timezones';
import { DOT_STEP, FIRST_COL, LAND_ROWS, LAT_AT_Y0, LON_AT_X0, PT_PER_DEG } from '../data/worldDots';

/** Fajr, roughly, in local solar time. */
export const FAJR_SOLAR_HOUR = 5;
/** Night for the map's shading: from about Maghrib/Isha until Fajr. */
export const NIGHT_FROM_SOLAR_HOUR = 18.5;

const COLS = LAND_ROWS[0].length;
export const MAP_W = COLS * DOT_STEP;
export const MAP_H = LAND_ROWS.length * DOT_STEP;

/** Map position of a latitude/longitude, in points. */
export function project(lat: number, lng: number) {
  return { x: (lng - LON_AT_X0) * PT_PER_DEG - DOT_STEP * FIRST_COL, y: (LAT_AT_Y0 - lat) * PT_PER_DEG };
}

export function lngAt(x: number) {
  return LON_AT_X0 + (x + DOT_STEP * FIRST_COL) / PT_PER_DEG;
}

export const wrapHour = (h: number) => ((h % 24) + 24) % 24;

/** Longitude where it is Fajr right now. */
export function fajrLongitude(now: Date) {
  const utcHours = now.getUTCHours() + now.getUTCMinutes() / 60;
  return ((((FAJR_SOLAR_HOUR - utcHours) * 15 + 180) % 360) + 360) % 360 - 180;
}

export type Pt = { x: number; y: number };

/** The map dots of a country; `tiny` when it has none of its own and gets a single light instead. */
export function countryLights(code: string): { dots: Pt[]; tiny: boolean } {
  const own = COUNTRY_DOTS[code];
  if (own) return { dots: own.map((i) => ({ x: 3 + DOT_STEP * (i % COLS), y: 3 + DOT_STEP * Math.floor(i / COLS) })), tiny: false };
  const p = countryPoint(code);
  return { dots: p ? [project(p.lat, p.lng)] : [], tiny: true };
}

/** Where to scroll the map to see a country. */
export function countryCentreX(code: string): number | null {
  const { dots } = countryLights(code);
  return dots.length ? dots.reduce((n, d) => n + d.x, 0) / dots.length : null;
}

/** How brightly a country glows: one person is clearly visible, hundreds are full brightness. */
export function glowLevel(praying: number): number {
  return Math.min(1, 0.55 + 0.18 * Math.log10(Math.max(1, praying)));
}
