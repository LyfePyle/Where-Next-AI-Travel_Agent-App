/**
 * Map a place to the nearest commercial airport city code Aviasales can search.
 * Cities come from Travelpayouts' public city list (has_flightable_airport).
 * A place with no flightable city of its own, such as Lucerne, uses the nearest
 * one within NEAREST_AIRPORT_MAX_KM. Farther than that, there is no match.
 */

export const NEAREST_AIRPORT_MAX_KM = 200;
const CITIES_URL = 'https://api.travelpayouts.com/data/en/cities.json';

export interface FlightableCity {
  code: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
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

function closest(cities: FlightableCity[], coords: { lat: number; lon: number }): { city: FlightableCity; km: number } | null {
  let best: { city: FlightableCity; km: number } | null = null;
  for (const city of cities) {
    const km = haversineKm(coords.lat, coords.lon, city.lat, city.lon);
    if (!best || km < best.km) best = { city, km };
  }
  return best;
}

export function pickFlightableCode(
  placeName: string,
  countryIso: string | null,
  cities: FlightableCity[],
  coords: { lat: number; lon: number } | null
): AirportPick {
  const name = foldPlaceName(placeName);
  let matches = name ? cities.filter((city) => foldPlaceName(city.name) === name) : [];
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
  const near = closest(cities, coords);
  if (!near || near.km > NEAREST_AIRPORT_MAX_KM) return { code: null, needsCoords: false };
  return { code: near.city.code, needsCoords: false };
}

export function loadFlightableCities(): Promise<FlightableCity[]> {
  if (!citiesPromise) {
    citiesPromise = fetch(CITIES_URL, { headers: { Accept: 'application/json' } })
      .then(async (res) => {
        if (!res.ok) throw new Error(`cities ${res.status}`);
        const rows = (await res.json()) as CityRow[];
        return rows.flatMap((row) => {
          const code = row.code?.trim().toUpperCase() ?? '';
          const lat = row.coordinates?.lat;
          const lon = row.coordinates?.lon;
          if (!row.has_flightable_airport || !/^[A-Z]{3}$/.test(code)) return [];
          if (typeof lat !== 'number' || typeof lon !== 'number') return [];
          return [{ code, name: row.name?.trim() || code, country: (row.country_code ?? '').toUpperCase(), lat, lon }];
        });
      })
      .catch((err) => {
        citiesPromise = null;
        throw err;
      });
  }
  return citiesPromise;
}
