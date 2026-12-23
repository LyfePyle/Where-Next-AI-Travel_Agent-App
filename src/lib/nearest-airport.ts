/**
 * Map a place to the nearest commercial airport city code Aviasales can search.
 * Cities come from Travelpayouts' public city list (has_flightable_airport).
 * A place with no flightable city of its own, such as Lucerne, uses the nearest
 * one within NEAREST_AIRPORT_MAX_KM. Farther than that, there is no match.
 */

import { airports } from '@/data/airports';

export const NEAREST_AIRPORT_MAX_KM = 200;
const CITIES_URL = 'https://api.travelpayouts.com/data/en/cities.json';
const AIRPORTS_URL = 'https://api.travelpayouts.com/data/en/airports.json';

/** Spellings the city list does not use. */
const NAME_ALIASES: Record<string, string> = {
  mykonos: 'mikonos',
  santorini: 'thira',
  marrakesh: 'marrakech',
  'new york city': 'new york',
};

export interface FlightableCity {
  code: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
  /** A hub people actually fly into, not a closer municipal field. */
  major?: boolean;
}

export interface AirportPick {
  code: string | null;
  /** True when a coordinate is required before the pick is final. */
  needsCoords: boolean;
}

interface CityRow {
  code?: string;
  name?: string;
  country_code?: string;
  coordinates?: { lat?: number; lon?: number };
  has_flightable_airport?: boolean;
}

interface AirportRow {
  code?: string;
  name?: string;
  city_code?: string;
  iata_type?: string;
  flightable?: boolean;
}

let citiesPromise: Promise<FlightableCity[]> | null = null;

export function foldPlaceName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function haversineKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLon = (bLon - aLon) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

function closest(
  cities: FlightableCity[],
  coords: { lat: number; lon: number },
  maxKm = Infinity
): { city: FlightableCity; km: number } | null {
  let best: { city: FlightableCity; km: number } | null = null;
  for (const city of cities) {
    const km = haversineKm(coords.lat, coords.lon, city.lat, city.lon);
    if (km > maxKm) continue;
    if (!best || km < best.km) best = { city, km };
  }
  return best;
}

function placeNameKey(value: string): string {
  const folded = foldPlaceName(value).replace(/[^a-z0-9]+/g, ' ').trim();
  return NAME_ALIASES[folded] || folded;
}

function sameCountryCode(cityCountry: string, countryIso: string | null): boolean {
  if (!countryIso) return true;
  return cityCountry.toUpperCase() === countryIso.toUpperCase();
}

/** The town's own flightable city, or null when the list has no airport there. */
export function ownFlightableCity(
  placeName: string,
  countryIso: string | null,
  cities: FlightableCity[] = installedCities()
): FlightableCity | null {
  const name = placeNameKey(placeName.split(',')[0] || placeName);
  if (!name) return null;
  let matches = cities.filter((city) => placeNameKey(city.name) === name);
  if (countryIso) {
    const inCountry = matches.filter((city) => sameCountryCode(city.country, countryIso));
    if (inCountry.length > 0) matches = inCountry;
    else if (matches.length === 1 && matches[0].country !== countryIso.toUpperCase()) matches = [];
  }
  if (matches.length === 1) return matches[0];
  return null;
}

/** Nearest major hub within range, then any flightable city if no hub is close. */
export function nearbyMajorFlightable(
  coords: { lat: number; lon: number },
  countryIso: string | null,
  cities: FlightableCity[] = installedCities(),
  maxKm = NEAREST_AIRPORT_MAX_KM
): FlightableCity | null {
  const pool = countryIso ? cities.filter((city) => sameCountryCode(city.country, countryIso)) : cities;
  const majors = pool.filter((city) => city.major);
  const majorNear = closest(majors, coords, maxKm);
  const nearest = closest(pool, coords, maxKm);
  // A close commercial field beats a hub that is much farther away. Göreme stays on NAV, not Mersin.
  if (
    majorNear &&
    nearest &&
    nearest.city.code !== majorNear.city.code &&
    nearest.km <= 35 &&
    majorNear.km - nearest.km >= 80
  ) {
    return nearest.city;
  }
  if (majorNear) return majorNear.city;
  // No hub in range: a town such as Göreme still uses its own nearby field.
  return nearest?.city ?? null;
}

export function pickFlightableCode(
  placeName: string,
  countryIso: string | null,
  cities: FlightableCity[],
  coords: { lat: number; lon: number } | null
): AirportPick {
  const name = placeNameKey(placeName);
  let matches = name ? cities.filter((city) => placeNameKey(city.name) === name) : [];
  if (countryIso && matches.length > 1) {
    const inCountry = matches.filter((city) => city.country === countryIso);
    if (inCountry.length > 0) matches = inCountry;
  } else if (countryIso && matches.length === 1 && matches[0].country !== countryIso) {
    matches = [];
  }

  if (matches.length === 1) return { code: matches[0].code, needsCoords: false };
  if (matches.length > 1) {
    if (!coords) return { code: null, needsCoords: true };
    return { code: closest(matches, coords)?.city.code ?? null, needsCoords: false };
  }
  if (!coords) return { code: null, needsCoords: true };
  const near = nearbyMajorFlightable(coords, countryIso, cities);
  return { code: near?.code ?? null, needsCoords: false };
}

let installed: FlightableCity[] | null = null;

export function installedCities(): FlightableCity[] {
  return installed ?? [];
}

/** Share one loaded list with Overview, Getting there and Bookings. */
export function installFlightableCities(cities: FlightableCity[]): void {
  installed = cities;
}

function majorName(name: string): boolean {
  return /international|portela|marco polo|strauss|macdonald|stanfield|ngurah|menara|c[oô]te d.?azur|keflavik|kansai/i.test(
    name
  );
}

async function majorCityCodes(localCodes: Set<string>): Promise<Set<string>> {
  const major = new Set(localCodes);
  try {
    const res = await fetch(AIRPORTS_URL, { headers: { Accept: 'application/json' } });
    if (!res.ok) return major;
    const rows = (await res.json()) as AirportRow[];
    for (const row of rows) {
      if (!row.flightable || row.iata_type !== 'airport') continue;
      const code = row.code?.trim().toUpperCase() ?? '';
      const city = row.city_code?.trim().toUpperCase() || code;
      if (majorName(row.name || '') || localCodes.has(code) || localCodes.has(city)) {
        if (code) major.add(code);
        if (city) major.add(city);
      }
    }
  } catch {
    /* A missing airport file still leaves the local hubs marked major. */
  }
  return major;
}

function citiesFromRows(rows: CityRow[], major: Set<string>): FlightableCity[] {
  return rows.flatMap((row) => {
    const code = row.code?.trim().toUpperCase() ?? '';
    const lat = row.coordinates?.lat;
    const lon = row.coordinates?.lon;
    if (!row.has_flightable_airport || !/^[A-Z]{3}$/.test(code)) return [];
    if (typeof lat !== 'number' || typeof lon !== 'number') return [];
    return [
      {
        code,
        name: row.name?.trim() || code,
        country: (row.country_code ?? '').toUpperCase(),
        lat,
        lon,
        major: major.has(code),
      },
    ];
  });
}

export function loadFlightableCities(localCodes: string[] = []): Promise<FlightableCity[]> {
  if (!citiesPromise) {
    citiesPromise = (async () => {
      const local = new Set([...airports.map((airport) => airport.code), ...localCodes].map((code) => code.toUpperCase()));
      try {
        const res = await fetch(CITIES_URL, { headers: { Accept: 'application/json' } });
        if (!res.ok) throw new Error(`cities ${res.status}`);
        const rows = (await res.json()) as CityRow[];
        const major = await majorCityCodes(local);
        const cities = citiesFromRows(rows, major);
        installFlightableCities(cities);
        return cities;
      } catch {
        citiesPromise = null;
        return installedCities();
      }
    })();
  }
  return citiesPromise;
}
