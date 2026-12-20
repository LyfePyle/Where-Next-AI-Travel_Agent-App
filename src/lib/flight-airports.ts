/**
 * Flight search needs an airport code. A city name lets Expedia guess,
 * and a failed guess falls back to wherever the person is standing.
 */

import { airports } from '@/data/airports';
import { airportForLabel, airportNameForCode } from '@/lib/island-places';
import { nearestFlightableCode } from '@/lib/travelpayouts';
import { recognizePlace } from '@/lib/trip-context';

const IATA = /^[A-Za-z]{3}$/;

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
  const city = fold(cityOf(raw));
  if (!city) return null;
  const hit = airports.find((airport) => fold(airport.city) === city);
  return hit?.code ?? null;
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
