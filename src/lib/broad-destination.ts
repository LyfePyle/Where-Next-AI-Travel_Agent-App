import { distanceKm } from '@/lib/geocode-place';
import { lookupIslandPlace, stayTownsOnIsland } from '@/lib/island-places';
import { cleanCityName, stripIslandAffixes } from '@/lib/place-display-name';
import { isTravelPlaceName, travelPlaceKind } from '@/lib/travel-places';
import { stopCountRange } from '@/lib/trip-stop-scale';

/** Islands, regions, and countries that should offer several routes, not one card. */
const EXTRA = new Set([
  'bali',
  'tuscany',
  'toscana',
  'swiss alps',
  'amalfi coast',
  'patagonia',
  'santorini',
  'iceland',
  'morocco',
  'thailand',
  'japan',
  'greece',
  'indonesia',
  'italy',
  'france',
  'phuket',
  'maui',
  'koh samui',
  'ko samui',
  'sicily',
  'sicilia',
]);

export type BroadFillRoute = {
  destination: string;
  city: string;
  country: string;
  stops: string[];
};

const REGION_TOWNS: Record<string, { country: string; countries?: string[]; towns: string[] }> = {
  bali: {
    country: 'Indonesia',
    towns: [
      'Ubud',
      'Amed',
      'Nusa Lembongan',
      'Canggu',
      'Uluwatu',
      'Sanur',
      'Seminyak',
      'Nusa Penida',
      'Lovina',
      'Jimbaran',
      'Nusa Dua',
      'Tulamben',
      'Pemuteran',
      'Padangbai',
      'Candidasa',
      'Sidemen',
      'Munduk',
    ],
  },
  tuscany: {
    country: 'Italy',
    towns: ['Florence', 'Siena', 'Lucca', 'Pisa', 'Pienza', 'San Gimignano', 'Volterra', 'Arezzo', 'Cortona'],
  },
  toscana: {
    country: 'Italy',
    towns: ['Florence', 'Siena', 'Lucca', 'Pisa', 'Pienza', 'San Gimignano', 'Volterra', 'Arezzo', 'Cortona'],
  },
  'swiss alps': {
    country: 'Switzerland',
    towns: [
      'Interlaken',
      'Zermatt',
      'Grindelwald',
      'Lauterbrunnen',
      'Wengen',
      'Murren',
      'Lucerne',
      'Andermatt',
      'St. Moritz',
      'Davos',
      'Verbier',
    ],
  },
  'amalfi coast': {
    country: 'Italy',
    towns: ['Positano', 'Amalfi', 'Ravello', 'Sorrento', 'Capri'],
  },
  patagonia: {
    country: 'Argentina',
    countries: ['Argentina', 'Chile'],
    towns: ['El Calafate', 'El Chaltén', 'Bariloche', 'Puerto Natales', 'Punta Arenas'],
  },
  thailand: {
    country: 'Thailand',
    towns: ['Bangkok', 'Chiang Mai', 'Phuket', 'Krabi', 'Koh Lanta'],
  },
  phuket: {
    country: 'Thailand',
    towns: ['Patong', 'Kata', 'Karon', 'Phuket Old Town', 'Kamala', 'Rawai'],
  },
  maui: {
    country: 'United States',
    towns: ['Lahaina', 'Kihei', 'Wailea', 'Paia', 'Hana', 'Kahului'],
  },
  'koh samui': {
    country: 'Thailand',
    towns: ['Chaweng', 'Lamai', 'Bophut', 'Maenam', 'Nathon'],
  },
  'ko samui': {
    country: 'Thailand',
    towns: ['Chaweng', 'Lamai', 'Bophut', 'Maenam', 'Nathon'],
  },
  sicily: {
    country: 'Italy',
    towns: ['Palermo', 'Catania', 'Taormina', 'Syracuse', 'Cefalu', 'Agrigento'],
  },
  sicilia: {
    country: 'Italy',
    towns: ['Palermo', 'Catania', 'Taormina', 'Syracuse', 'Cefalu', 'Agrigento'],
  },
};

const DISPLAY_NAMES: Record<string, string> = {
  bali: 'Bali',
  tuscany: 'Tuscany',
  toscana: 'Tuscany',
  'swiss alps': 'Swiss Alps',
  'amalfi coast': 'Amalfi Coast',
  patagonia: 'Patagonia',
  phuket: 'Phuket',
  maui: 'Maui',
  'koh samui': 'Koh Samui',
  'ko samui': 'Koh Samui',
  sicily: 'Sicily',
  sicilia: 'Sicily',
};

function foldPlace(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function addNameVariants(target: string[], name: string) {
  const cleaned = cleanCityName(name);
  if (!cleaned) return;
  target.push(cleaned);
  const stripped = stripIslandAffixes(cleaned);
  if (stripped && foldPlace(stripped) !== foldPlace(cleaned)) target.push(stripped);
}

/**
 * Names that can identify the chosen place: the picker head, Island-word
 * variants, and the region in "Place, Region, Country". The country tail is
 * left out so Paris, France stays a city.
 */
export function destinationMatchNames(value: string): string[] {
  const raw = value.trim();
  if (!raw) return [];
  const parts = raw.split(',').map((part) => part.trim()).filter(Boolean);
  const names: string[] = [];
  if (parts[0]) addNameVariants(names, parts[0]);
  if (parts.length >= 3) {
    for (let i = 1; i < parts.length - 1; i++) addNameVariants(names, parts[i]);
  }
  return names;
}

function isKnownBroadName(name: string): boolean {
  const key = foldPlace(name);
  if (!key) return false;
  if (isTravelPlaceName(name) || EXTRA.has(key) || EXTRA.has(name.toLowerCase())) return true;
  return Boolean(lookupIslandPlace(name)?.dropAsStop);
}

function displayRegionName(name: string): string {
  const key = foldPlace(name);
  if (DISPLAY_NAMES[key]) return DISPLAY_NAMES[key];
  const island = lookupIslandPlace(name);
  if (island?.dropAsStop) return island.city;
  return name;
}

export function broadPlaceName(value: string): string {
  const names = destinationMatchNames(value);
  for (const name of names) {
    if (!isKnownBroadName(name)) continue;
    const kind = travelPlaceKind(name);
    if (kind === 'Country' || kind === 'Continent') continue;
    return displayRegionName(name);
  }
  for (const name of names) {
    if (isTravelPlaceName(name)) return name;
  }
  return value.split(',')[0]?.trim() || value.trim();
}

export function isBroadDestination(value: string | null | undefined): boolean {
  const raw = (value || '').trim();
  if (!raw) return false;
  if (isTravelPlaceName(raw)) return true;
  return destinationMatchNames(raw).some((name) => isKnownBroadName(name));
}

/** Islands and regions need several town mixes. A country already has the pick-cities flow. */
export function needsTownMixes(value: string | null | undefined): boolean {
  if (!isBroadDestination(value)) return false;
  const raw = (value || '').trim();
  const name = broadPlaceName(raw);
  const kind = travelPlaceKind(name) ?? travelPlaceKind(raw);
  return kind !== 'Country' && kind !== 'Continent';
}

function titleForStops(stops: string[]): string {
  if (stops.length === 2) return `${stops[0]} and ${stops[1]}`;
  return `${stops.slice(0, -1).join(', ')} and ${stops[stops.length - 1]}`;
}

export function listedTownsForPlace(
  destination: string
): { country: string; countries?: string[]; towns: string[] } | null {
  return townsForPlace(destination);
}

function townsForPlace(
  destination: string
): { country: string; countries?: string[]; towns: string[] } | null {
  const names = destinationMatchNames(destination);
  const canonical = broadPlaceName(destination);
  if (canonical) names.unshift(canonical);
  for (const name of names) {
    const key = foldPlace(name);
    if (REGION_TOWNS[key]) return REGION_TOWNS[key];
    if (REGION_TOWNS[name.toLowerCase()]) return REGION_TOWNS[name.toLowerCase()];
    const island = lookupIslandPlace(name);
    if (!island) continue;
    const towns = stayTownsOnIsland(island.island);
    if (towns.length < 2) continue;
    return { country: island.country, towns };
  }
  return null;
}

function foldTown(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const TOWN_ALIASES: Record<string, string> = {
  murren: 'murren',
  muerren: 'murren',
  'st moritz': 'st moritz',
  'saint moritz': 'st moritz',
  lembongan: 'nusa lembongan',
  penida: 'nusa penida',
};

function countryFitsListed(
  listed: { country: string; countries?: string[] },
  country?: string
): boolean {
  if (!country?.trim()) return true;
  const allowedCountries = listed.countries?.length ? listed.countries : [listed.country];
  return allowedCountries.some((name) => foldTown(country) === foldTown(name));
}

function townOnList(listed: { towns: string[] }, stop: string): boolean {
  const town = foldTown(stop);
  const alias = TOWN_ALIASES[town] ?? town;
  return listed.towns.some((name) => {
    const key = foldTown(name);
    return key === town || key === alias || town.includes(key) || key.includes(town);
  });
}

function regionRadiusKm(destination: string): number {
  const key = foldTown(broadPlaceName(destination) || destination);
  if (key === 'bali' || key === 'phuket' || key === 'maui' || key === 'koh samui' || key === 'ko samui') {
    return 100;
  }
  if (key === 'swiss alps' || key === 'patagonia') return 280;
  return 160;
}

function townCoord(stop: string): { lat: number; lng: number } | null {
  const island = lookupIslandPlace(stop);
  if (island) return { lat: island.lat, lng: island.lng };
  return null;
}

function regionCenter(destination: string): { lat: number; lng: number } | null {
  const island = lookupIslandPlace(broadPlaceName(destination) || destination);
  if (island) return { lat: island.lat, lng: island.lng };
  const listed = townsForPlace(destination);
  if (!listed) return null;
  const coords = listed.towns
    .map((town) => townCoord(town))
    .filter((place): place is { lat: number; lng: number } => Boolean(place));
  if (!coords.length) return null;
  return {
    lat: coords.reduce((sum, place) => sum + place.lat, 0) / coords.length,
    lng: coords.reduce((sum, place) => sum + place.lng, 0) / coords.length,
  };
}

function stopNearRegion(destination: string, stop: string): boolean {
  const stopPlace = lookupIslandPlace(stop);
  const destIsland = lookupIslandPlace(broadPlaceName(destination) || destination);
  if (destIsland && stopPlace && stopPlace.island === destIsland.island) return true;
  const stopCoord = townCoord(stop);
  const center = regionCenter(destination);
  if (!stopCoord || !center) return false;
  const km = distanceKm(
    { lat: center.lat, lon: center.lng },
    { lat: stopCoord.lat, lon: stopCoord.lng }
  );
  return km <= regionRadiusKm(destination);
}

/** True when a stop belongs in the requested island or region. Countries accept any town. */
export function stopFitsRegion(destination: string, stop: string, country?: string): boolean {
  const listed = townsForPlace(destination);
  if (!listed) return true;
  if (!countryFitsListed(listed, country)) return false;
  if (stopNearRegion(destination, stop)) return true;
  return townOnList(listed, stop);
}

export function routeFitsRegion(
  destination: string,
  stops: string[] | undefined,
  country?: string,
  title?: string
): boolean {
  if (!needsTownMixes(destination)) return true;
  const honestMix = /\b(french alps|swiss\s*&\s*french alps)\b/i.test(title || '');
  if (honestMix && /swiss alps/i.test(destination)) {
    const french = new Set(['chamonix', 'annecy', 'megeve', 'megève']);
    return (stops ?? []).every(
      (stop) => stopFitsRegion(destination, stop, country) || french.has(foldTown(stop))
    );
  }
  return (stops ?? []).every((stop) => stopFitsRegion(destination, stop, country));
}

function rotateTowns(towns: string[], offset: number, count: number): string[] {
  const picked: string[] = [];
  for (let i = 0; i < towns.length && picked.length < count; i++) {
    picked.push(towns[(offset + i) % towns.length]);
  }
  return picked;
}

/** Distinct town mixes used when a region still has fewer than 3 routes. */
export function fillRoutesForPlace(destination: string, nights = 7): BroadFillRoute[] {
  const listed = townsForPlace(destination);
  if (!listed || listed.towns.length < 2) return [];
  const { country, towns } = listed;
  const { target } = stopCountRange(nights);
  const count = Math.min(target, towns.length);
  const routes: BroadFillRoute[] = [];
  const seen = new Set<string>();
  for (let offset = 0; offset < towns.length && routes.length < 4; offset += Math.max(1, count - 1)) {
    const unique = [...new Set(rotateTowns(towns, offset, count))];
    if (unique.length < Math.min(2, count)) continue;
    const key = unique.map((stop) => stop.toLowerCase()).sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    routes.push({
      destination: titleForStops(unique),
      city: unique[0],
      country,
      stops: unique,
    });
  }
  return routes;
}

export function distinctStopMixes(
  suggestions: Array<{ stops?: unknown }>
): number {
  const seen = new Set<string>();
  for (const suggestion of suggestions) {
    const stops = Array.isArray(suggestion.stops)
      ? suggestion.stops.map((stop) => String(stop || '').trim().toLowerCase()).filter(Boolean)
      : [];
    if (stops.length < 2) continue;
    seen.add(stops.join('>'));
  }
  return seen.size;
}
