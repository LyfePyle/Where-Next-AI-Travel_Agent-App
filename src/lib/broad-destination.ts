import { lookupIslandPlace, stayTownsOnIsland } from '@/lib/island-places';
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
]);

export type BroadFillRoute = {
  destination: string;
  city: string;
  country: string;
  stops: string[];
};

const REGION_TOWNS: Record<string, { country: string; towns: string[] }> = {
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
  thailand: {
    country: 'Thailand',
    towns: ['Bangkok', 'Chiang Mai', 'Phuket', 'Krabi', 'Koh Lanta'],
  },
};

export function broadPlaceName(value: string): string {
  return value.split(',')[0]?.trim() || value.trim();
}

export function isBroadDestination(value: string | null | undefined): boolean {
  const raw = (value || '').trim();
  if (!raw) return false;
  const name = broadPlaceName(raw);
  if (isTravelPlaceName(name) || isTravelPlaceName(raw)) return true;
  if (EXTRA.has(name.toLowerCase())) return true;
  const island = lookupIslandPlace(name);
  return Boolean(island?.dropAsStop);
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

function townsForPlace(destination: string): { country: string; towns: string[] } | null {
  const name = broadPlaceName(destination).toLowerCase();
  if (REGION_TOWNS[name]) return REGION_TOWNS[name];
  const island = lookupIslandPlace(name);
  if (!island) return null;
  const towns = stayTownsOnIsland(island.island);
  if (towns.length < 2) return null;
  return { country: island.country, towns };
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

/** True when a stop belongs in the requested island or region. Countries accept any town. */
export function stopFitsRegion(destination: string, stop: string, country?: string): boolean {
  const listed = townsForPlace(destination);
  if (!listed) return true;
  const town = foldTown(stop);
  const alias = TOWN_ALIASES[town] ?? town;
  const allowed = listed.towns.some((name) => {
    const key = foldTown(name);
    return key === town || key === alias || town.includes(key) || key.includes(town);
  });
  if (!allowed) return false;
  if (!country?.trim()) return true;
  return foldTown(country) === foldTown(listed.country);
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
    if (unique.length < 2) continue;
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
