/**
 * A drive, train, or bus is not a real option across an ocean or past about 1,000 km.
 * Ferry corridors stay as they are. Short drives between neighbouring cities stay drives.
 */

import { distanceKm } from '@/lib/geocode-place';
import { englishCountryName, foldCountryKey } from '@/lib/english-country';

export const LONG_LEG_KM = 1000;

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
