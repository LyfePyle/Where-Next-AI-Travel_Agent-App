/**
 * Flight search needs an airport code. A city name lets Expedia guess,
 * and a failed guess falls back to wherever the person is standing.
 */

import { airports } from '@/data/airports';
import { AIRPORT_COORDS } from '@/lib/airport-coords';
import { airportForLabel, airportNameForCode } from '@/lib/island-places';
import {
  installFlightableCities,
  installedCities,
  loadFlightableCities,
  nearbyMajorFlightable,
  ownFlightableCity,
  type FlightableCity,
} from '@/lib/nearest-airport';
import { countryNameToIso, nearestFlightableCode } from '@/lib/travelpayouts';
import { recognizePlace } from '@/lib/trip-context';

const IATA = /^[A-Za-z]{3}$/;

/**
 * Travelpayouts city codes that are not the airport Expedia should search.
 * Aviasales keeps the city code. Expedia gets the main international airport.
 */
const EXPEDIA_AIRPORT: Record<string, string> = {
  OSA: 'KIX',
  REK: 'KEF',
  TYO: 'NRT',
  NYC: 'JFK',
  LON: 'LHR',
  PAR: 'CDG',
  ROM: 'FCO',
  MIL: 'MXP',
  CHI: 'ORD',
  WAS: 'IAD',
  BUE: 'EZE',
  SAO: 'GRU',
  RIO: 'GIG',
  SEL: 'ICN',
  BJS: 'PEK',
  SHA: 'PVG',
  MOW: 'SVO',
  STO: 'ARN',
  YMQ: 'YUL',
  YTO: 'YYZ',
  YEA: 'YEG',
  JKT: 'CGK',
  SPK: 'CTS',
  DTT: 'DTW',
  HOU: 'IAH',
  ORL: 'MCO',
  TCI: 'TFS',
  ANK: 'ESB',
  BHZ: 'CNF',
  BUH: 'OTP',
  IZM: 'ADB',
  BAK: 'GYD',
};

/** Airport code Expedia should search. City codes such as OSA become KIX. */
export function expediaAirportCode(code: string | null | undefined): string {
  const raw = (code ?? '').trim().toUpperCase();
  if (!raw) return '';
  return EXPEDIA_AIRPORT[raw] || raw;
}

function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function cityOf(label: string): string {
  return label.split(',')[0]?.trim() ?? '';
}

function countryIso(value: string | null | undefined): string | null {
  const raw = (value ?? '').trim();
  if (!raw) return null;
  return countryNameToIso(raw);
}

function localFallbackCities(): FlightableCity[] {
  return airports.flatMap((airport) => {
    const coord = AIRPORT_COORDS[airport.code];
    if (!coord) return [];
    return [
      {
        code: airport.code,
        name: airport.city,
        country: countryIso(airport.country) || '',
        lat: coord.lat,
        lon: coord.lng,
        major: true,
      },
    ];
  });
}

/** Load the Travelpayouts list once. A failed load keeps the local hubs. */
export async function ensureFlightableCities(): Promise<FlightableCity[]> {
  if (installedCities().length > 200) return installedCities();
  if (!installedCities().length) installFlightableCities(localFallbackCities());
  const loaded = await loadFlightableCities(airports.map((airport) => airport.code));
  if (loaded.length > 0) return loaded;
  return installedCities();
}

function ensureLocalCatalog(): void {
  if (!installedCities().length) installFlightableCities(localFallbackCities());
}

/** Airport in the town itself. A gateway such as Zurich for Lucerne does not count. */
export function ownAirportCode(label: string | null | undefined): string | null {
  ensureLocalCatalog();
  const raw = (label ?? '').trim();
  if (!raw) return null;
  if (IATA.test(raw)) return raw.toUpperCase();
  const known = recognizePlace(raw);
  if (known?.airport) return known.airport;
  const island = airportForLabel(raw);
  if (island?.code) return island.code;
  const city = fold(cityOf(raw));
  const localCity = city === 'new york city' ? 'new york' : city;
  const hit = airports.find((airport) => fold(airport.city) === localCity);
  if (hit) return hit.code;
  const listed = ownFlightableCity(cityOf(raw), countryIso(raw.split(',').slice(1).join(',')));
  return listed?.code ?? null;
}

export function nearbyMajorAirport(
  lat: number,
  lng: number,
  country?: string | null
): { code: string; city: string; name: string; country: string } | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  ensureLocalCatalog();
  const near = nearbyMajorFlightable({ lat, lon: lng }, countryIso(country));
  if (!near) return null;
  return { code: near.code, city: near.name, name: near.name, country: near.country };
}

/** Known airport code for a place, or null when the catalogs do not name one. */
export function knownAirportCode(label: string | null | undefined): string | null {
  const raw = (label ?? '').trim();
  if (!raw) return null;
  if (IATA.test(raw)) return raw.toUpperCase();
  const known = recognizePlace(raw);
  if (known?.airport) return known.airport;
  if (known?.gateway) return known.gateway;
  const island = airportForLabel(raw);
  if (island?.code) return island.code;
  const own = ownAirportCode(raw);
  if (own) return own;
  return null;
}

/** Airport code for flight search. Falls back to the nearest flightable city. */
export async function resolveAirportCode(
  label: string | null | undefined,
  country?: string
): Promise<string | null> {
  const known = knownAirportCode(label);
  if (known) return known;
  const raw = (label ?? '').trim();
  if (!raw) return null;
  return nearestFlightableCode(raw, country);
}

export function airportCityName(codeOrPlace: string): string {
  const code = knownAirportCode(codeOrPlace);
  if (code) {
    const hit = airports.find((airport) => airport.code === code);
    if (hit) return hit.city;
    const island = airportNameForCode(code);
    if (island) return island;
  }
  return cityOf(codeOrPlace) || codeOrPlace;
}
