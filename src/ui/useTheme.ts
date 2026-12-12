import { createContext, useContext } from 'react';
import { useColorScheme } from 'react-native';
import { day, night, type Palette } from './tokens';

const Override = createContext<Palette | null>(null);

/**
 * Forces one palette for everything inside it, e.g. `<PaletteOverride value={night}>`
 * on Together, which is always dark like prayer.
 */
export const PaletteOverride = Override;

/**
 * Palette for daytime screens. The System / Light / Dark setting is applied
 * app-wide with Appearance.setColorScheme (see app/_layout.tsx), so the
 * colour scheme reported here already reflects it.
 */
export function usePalette(): Palette {
  const forced = useContext(Override);
  const scheme = useColorScheme();
  return forced ?? (scheme === 'dark' ? night : day);
}

/** Prayer screens are always dark, whatever the setting. */
export function useNightPalette(): Palette {
  return night;
}
