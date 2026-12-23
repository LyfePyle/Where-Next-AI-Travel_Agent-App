/**
 * A drive, train, or bus is not a real option across an ocean or past about 1,000 km.
 * Ferry corridors stay as they are. Short drives between neighbouring cities stay drives.
 */

import { distanceKm } from '@/lib/geocode-place';
import { englishCountryName, foldCountryKey } from '@/lib/english-country';

export const LONG_LEG_KM = 1000;
/** About four hours at intercity rail speed. Longer hops stay a drive or a flight. */
export const RAIL_HOP_KM = 400;

const RAIL_COUNTRY = new Set(['japan', 'south korea', 'korea', 'taiwan']);

type Continent = 'north-america' | 'south-america' | 'europe' | 'africa' | 'asia' | 'oceania';

const CONTINENT: Record<string, Continent> = {};

function add(continent: Continent, names: string[]) {
  for (const name of names) CONTINENT[foldCountryKey(name)] = continent;
}

add('north-america', [
  'canada', 'united states', 'usa', 'mexico', 'costa rica', 'panama', 'guatemala',
  'belize', 'honduras', 'nicaragua', 'el salvador', 'cuba', 'jamaica', 'bahamas',
]);
add('south-america', [
  'brazil', 'argentina', 'chile', 'peru', 'colombia', 'ecuador', 'bolivia',
  'uruguay', 'paraguay', 'venezuela',
]);
add('europe', [
  'united kingdom', 'england', 'scotland', 'wales', 'ireland', 'france', 'spain',
  'portugal', 'italy', 'germany', 'switzerland', 'austria', 'hungary', 'slovakia',
  'poland', 'czechia', 'czech republic', 'netherlands', 'belgium', 'luxembourg',
  'sweden', 'norway', 'denmark', 'finland', 'iceland', 'greece', 'croatia',
  'slovenia', 'romania', 'bulgaria', 'serbia', 'ukraine', 'estonia', 'latvia',
  'lithuania', 'malta', 'cyprus',
]);
add('africa', [
  'south africa', 'morocco', 'egypt', 'kenya', 'tanzania', 'ghana', 'nigeria',
  'tunisia', 'ethiopia', 'namibia', 'senegal',
]);
add('asia', [
  'japan', 'china', 'thailand', 'vietnam', 'indonesia', 'malaysia', 'singapore',
  'india', 'south korea', 'taiwan', 'philippines', 'cambodia', 'laos', 'nepal',
  'sri lanka', 'united arab emirates', 'turkey', 'israel', 'jordan',
]);
add('oceania', ['australia', 'new zealand', 'fiji']);

export function continentOfPlace(label: string): Continent | null {
  const parts = label.split(',').map((part) => part.trim()).filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    const english = foldCountryKey(englishCountryName(parts[i]));
    const direct = foldCountryKey(parts[i]);
    const hit = CONTINENT[english] ?? CONTINENT[direct];
    if (hit) return hit;
  }
  return null;
}

function railRegion(label: string): string | null {
  if (continentOfPlace(label) === 'europe') return 'europe';
  const parts = label.split(',').map((part) => part.trim()).filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    const key = foldCountryKey(englishCountryName(parts[i]));
    if (RAIL_COUNTRY.has(key)) return key;
  }
  return null;
}

/** Both ends are in Europe, Japan, South Korea, or Taiwan, so a train is the ground hop. */
export function sameRailRegion(fromLabel: string, toLabel: string): boolean {
  const left = railRegion(fromLabel);
  const right = railRegion(toLabel);
  return Boolean(left && left === right);
}

/** Neighbouring cities in Europe, Japan, South Korea, or Taiwan. */
export function shortRailHop(
  fromLabel: string,
  toLabel: string,
  from?: { lat: number; lng: number } | null,
  to?: { lat: number; lng: number } | null
): boolean {
  const left = railRegion(fromLabel);
  const right = railRegion(toLabel);
  if (!left || left !== right) return false;
  if (!from || !to) return false;
  const km = distanceKm({ lat: from.lat, lon: from.lng }, { lat: to.lat, lon: to.lng });
  return km > 0 && km <= RAIL_HOP_KM;
}

export function groundLegIsImpossible(
  fromLabel: string,
  toLabel: string,
  from?: { lat: number; lng: number } | null,
  to?: { lat: number; lng: number } | null
): boolean {
  const left = continentOfPlace(fromLabel);
  const right = continentOfPlace(toLabel);
  if (left && right && left !== right) return true;
  if (
    from &&
    to &&
    Number.isFinite(from.lat) &&
    Number.isFinite(from.lng) &&
    Number.isFinite(to.lat) &&
    Number.isFinite(to.lng)
  ) {
    const km = distanceKm({ lat: from.lat, lon: from.lng }, { lat: to.lat, lon: to.lng });
    if (km > LONG_LEG_KM) return true;
  }
  return false;
}
