/**
 * Parse nearby-stop suggestions and flag selections that span far-apart regions.
 */

import { kmBetween } from '@/lib/geocode-itinerary-block';
import { cleanCityName } from '@/lib/place-display-name';
import { storedStopCoords } from '@/lib/place-confirmation';
import type { CountryStopGroup } from '@/lib/trip-stops';
import type { TripStop } from '@/types/trip';

export type NearbyPlace = {
  name: string;
  country: string;
  reason: string;
};

/** Soft warning only. Europe tours stay under this; Victoria–Maldives does not. */
export const FAR_APART_KM = 4000;

/**
 * Coarse travel regions for stops that do not have coordinates yet.
 * Suggestion cards are unpinned until save, so a kilometre check cannot
 * see Victoria + Maldives until after geocoding.
 */
const TRAVEL_REGION_BY_COUNTRY: Record<string, string> = {};

function assignRegion(region: string, countries: string[]) {
  for (const country of countries) {
    TRAVEL_REGION_BY_COUNTRY[country] = region;
  }
}

assignRegion('europe', [
  'albania', 'andorra', 'austria', 'belarus', 'belgium', 'bosnia and herzegovina',
  'bulgaria', 'croatia', 'cyprus', 'czech republic', 'czechia', 'denmark', 'england',
  'estonia', 'finland', 'france', 'germany', 'greece', 'hungary', 'iceland', 'ireland',
  'italy', 'kosovo', 'latvia', 'liechtenstein', 'lithuania', 'luxembourg', 'malta',
  'moldova', 'monaco', 'montenegro', 'netherlands', 'the netherlands', 'north macedonia',
  'norway', 'poland', 'portugal', 'romania', 'san marino', 'scotland', 'serbia',
  'slovakia', 'slovenia', 'spain', 'sweden', 'switzerland', 'ukraine', 'united kingdom',
  'uk', 'great britain', 'britain', 'wales', 'vatican city',
]);
assignRegion('north-america', [
  'canada', 'united states', 'united states of america', 'usa', 'us', 'u.s.', 'u.s.a.',
  'mexico',
]);
assignRegion('central-america', [
  'belize', 'costa rica', 'el salvador', 'guatemala', 'honduras', 'nicaragua', 'panama',
]);
assignRegion('caribbean', [
  'antigua and barbuda', 'bahamas', 'barbados', 'cuba', 'dominica', 'dominican republic',
  'grenada', 'haiti', 'jamaica', 'puerto rico', 'saint lucia', 'trinidad and tobago',
]);
assignRegion('south-america', [
  'argentina', 'bolivia', 'brazil', 'chile', 'colombia', 'ecuador', 'guyana', 'paraguay',
  'peru', 'suriname', 'uruguay', 'venezuela',
]);
assignRegion('north-africa', [
  'algeria', 'egypt', 'libya', 'morocco', 'tunisia',
]);
assignRegion('west-africa', [
  'benin', 'ghana', 'guinea', 'ivory coast', "côte d'ivoire", 'liberia', 'mali',
  'nigeria', 'senegal', 'sierra leone', 'togo',
]);
assignRegion('east-africa', [
  'ethiopia', 'kenya', 'rwanda', 'tanzania', 'uganda',
]);
assignRegion('southern-africa', [
  'botswana', 'mozambique', 'namibia', 'south africa', 'zambia', 'zimbabwe',
]);
assignRegion('middle-east', [
  'bahrain', 'iran', 'iraq', 'israel', 'jordan', 'kuwait', 'lebanon', 'oman', 'qatar',
  'saudi arabia', 'turkey', 'united arab emirates', 'uae',
]);
assignRegion('south-asia', [
  'bangladesh', 'bhutan', 'india', 'nepal', 'pakistan', 'sri lanka',
]);
assignRegion('indian-ocean', ['maldives', 'seychelles', 'mauritius']);
assignRegion('southeast-asia', [
  'cambodia', 'indonesia', 'laos', 'malaysia', 'myanmar', 'philippines', 'singapore',
  'thailand', 'vietnam',
]);
assignRegion('east-asia', [
  'china', 'japan', 'mongolia', 'south korea', 'korea', 'republic of korea', 'taiwan',
  'hong kong',
]);
assignRegion('oceania', [
  'australia', 'new zealand', 'fiji',
]);
assignRegion('pacific', [
  'french polynesia', 'samoa', 'tonga', 'cook islands', 'new caledonia',
]);

function travelRegion(country: string): string | undefined {
  const key = country.trim().toLowerCase().replace(/^the\s+/, '');
  return TRAVEL_REGION_BY_COUNTRY[key];
}

/** True when known countries sit in two different travel regions. */
export function countriesSpanFarRegions(countries: string[]): boolean {
  const regions = new Set<string>();
  for (const country of countries) {
    const region = travelRegion(country);
    if (region) regions.add(region);
  }
  return regions.size >= 2;
}

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function parseNearbyPlaces(
  raw: unknown,
  alreadyNamed: string[] = [],
  limit = 6
): NearbyPlace[] {
  const src =
    raw && typeof raw === 'object' && Array.isArray((raw as { places?: unknown }).places)
      ? (raw as { places: unknown[] }).places
      : Array.isArray(raw)
        ? raw
        : [];

  const seen = new Set(alreadyNamed.map((n) => n.trim().toLowerCase()).filter(Boolean));
  const places: NearbyPlace[] = [];

  for (const row of src) {
    if (!row || typeof row !== 'object') continue;
    const o = row as Record<string, unknown>;
    const name = cleanCityName(str(o.name) || str(o.city) || str(o.place));
    const country = str(o.country);
    if (!name || !country) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    places.push({
      name,
      country,
      reason: str(o.reason) || str(o.why) || 'Nearby stop on the same trip',
    });
    if (places.length >= limit) break;
  }

  return places;
}

export function selectionIsFarApart(
  stops: Array<{ lat?: number; lng?: number; country?: string }>
): boolean {
  const points = stops
    .map((s) => storedStopCoords(s))
    .filter((p): p is { lat: number; lon: number } => p != null);
  if (points.length >= 2) {
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const km = kmBetween(
          { lat: points[i].lat, lng: points[i].lon },
          { lat: points[j].lat, lng: points[j].lon }
        );
        if (km >= FAR_APART_KM) return true;
      }
    }
  }
  const everyStopPinned = stops.length >= 2 && points.length === stops.length;
  if (everyStopPinned) return false;
  return countriesSpanFarRegions(stops.map((s) => s.country ?? ''));
}

function sameCity(a: TripStop, b: TripStop): boolean {
  const cityA = (a.city || a.destination.split(',')[0] || '').trim().toLowerCase();
  const cityB = (b.city || b.destination.split(',')[0] || '').trim().toLowerCase();
  const countryA = (a.country || '').trim().toLowerCase();
  const countryB = (b.country || '').trim().toLowerCase();
  return Boolean(cityA && cityA === cityB && countryA === countryB);
}

/** Append extra nearby stops into existing country groups (or a new group). */
export function mergeExtraStopsIntoGroups(
  groups: CountryStopGroup[],
  extras: TripStop[]
): CountryStopGroup[] {
  if (extras.length === 0) return groups;
  const next = groups.map((g) => ({ ...g, stops: [...g.stops] }));
  for (const stop of extras) {
    const country = stop.country?.trim() || 'Other';
    let group = next.find((g) => g.country.toLowerCase() === country.toLowerCase());
    if (!group) {
      group = { country, stops: [] };
      next.push(group);
    }
    if (group.stops.some((s) => s.id === stop.id || sameCity(s, stop))) continue;
    group.stops.push(stop);
  }
  return next;
}
