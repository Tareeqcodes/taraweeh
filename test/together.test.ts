import { describe, expect, it } from 'vitest';
import { redirectParams } from '../src/auth/redirect';
import { COUNTRY_DOTS } from '../src/data/countryDots';
import { cityForZone, countryCodeForZone, countryName } from '../src/data/timezones';
import { LAND_ROWS } from '../src/data/worldDots';
import { countryLights, fajrLongitude, glowLevel, MAP_H, MAP_W, project } from '../src/together/geo';

describe('sign-in redirect', () => {
  it('reads the PKCE code from the query', () => {
    expect(redirectParams('tahajjud://auth-callback?code=abc-123').code).toBe('abc-123');
  });
  it('reads tokens from the fragment and decodes errors', () => {
    const p = redirectParams('tahajjud://auth-callback#access_token=a.b&refresh_token=r&error_description=Access+denied%21');
    expect(p.access_token).toBe('a.b');
    expect(p.refresh_token).toBe('r');
    expect(p.error_description).toBe('Access denied!');
  });
  it('copes with no parameters', () => {
    expect(redirectParams('tahajjud://auth-callback')).toEqual({});
  });
});

describe('time zone → city', () => {
  it('names the city and country', () => {
    expect(cityForZone('Africa/Lagos')).toMatchObject({ city: 'Lagos', country: 'Nigeria' });
    expect(cityForZone('America/New_York')).toMatchObject({ city: 'New York', country: 'United States' });
  });
  it('follows old zone names', () => {
    expect(cityForZone('Asia/Calcutta')?.city).toBe('Kolkata');
  });
  it('returns null for unknown zones', () => {
    expect(cityForZone('Mars/Olympus')).toBeNull();
    expect(cityForZone('UTC')).toBeNull();
  });
});

describe('Together map', () => {
  it('puts the design’s cities where the design drew them', () => {
    // Design screen 16 (map 390 pt wide, starting 49 columns into ours).
    const shift = 49 * 7;
    const makkah = project(21.4225, 39.8262);
    expect(makkah.x - shift).toBeCloseTo(160.5, 0);
    expect(makkah.y).toBeCloseTo(116.4, 0);
    const lagos = project(6.5244, 3.3792);
    expect(lagos.x - shift).toBeCloseTo(76.8, 0);
  });
  it('covers the whole world', () => {
    expect(project(0, -180).x).toBeGreaterThanOrEqual(-4);
    expect(project(0, 180).x).toBeLessThanOrEqual(MAP_W + 4);
    expect(LAND_ROWS.every((r) => r.length === LAND_ROWS[0].length)).toBe(true);
  });
  it('places the Fajr line where it is 5 am solar time', () => {
    expect(fajrLongitude(new Date('2026-12-10T05:00:00Z'))).toBeCloseTo(0, 5);
    expect(fajrLongitude(new Date('2026-12-10T02:00:00Z'))).toBeCloseTo(45, 5); // Makkah-ish
    expect(fajrLongitude(new Date('2026-12-10T10:00:00Z'))).toBeCloseTo(-75, 5); // New York-ish
  });
});

describe('countries on the map', () => {
  it('gives every land dot to exactly one country', () => {
    const land = LAND_ROWS.join('').split('').filter((x) => x === '1').length;
    const all = Object.values(COUNTRY_DOTS).flat();
    expect(all.length).toBe(land);
    expect(new Set(all).size).toBe(land);
  });
  it('lights a whole country, and one point for tiny ones', () => {
    expect(countryLights('NG')).toMatchObject({ tiny: false });
    expect(countryLights('NG').dots.length).toBeGreaterThan(5);
    const sg = countryLights('SG');
    expect(sg.tiny).toBe(true);
    expect(sg.dots).toHaveLength(1);
    for (const d of [...countryLights('NG').dots, ...sg.dots]) {
      expect(d.x).toBeGreaterThan(0);
      expect(d.x).toBeLessThan(MAP_W);
      expect(d.y).toBeLessThan(MAP_H);
    }
  });
  it('puts a phone in its country, whatever the city', () => {
    const name = (tz: string) => countryName(countryCodeForZone(tz)!);
    expect(name('America/New_York')).toBe('United States'); // Miami's time zone
    expect(name('Asia/Kabul')).toBe('Afghanistan');
    expect(name('Asia/Shanghai')).toBe('China');
    expect(name('Europe/London')).toBe('United Kingdom');
  });
  it('glows brighter with more people, up to full', () => {
    expect(glowLevel(1)).toBeGreaterThan(0.5);
    expect(glowLevel(50)).toBeGreaterThan(glowLevel(5));
    expect(glowLevel(100000)).toBe(1);
  });
});
