/**
 * City-card board for the suggestions page.
 * Extra cards and "show different places" stay on this list.
 * They do not rerun the full trip search.
 */

import { englishCountryName } from '@/lib/english-country';
import { cleanCityName } from '@/lib/place-display-name';
import type { NearbyPlace } from '@/lib/nearby-places';
import type { PlaceSuggestion } from '@/lib/place-suggest';
import type { TripStop } from '@/types/trip';

export const MAX_CITY_REFRESHES = 5;
export const MAX_SELECTED_CITIES = 8;
export const ADD_MORE_COUNT = 3;

export const CITY_CALLS_COOKIE = 'wn_city_calls';

export const CITY_LIMIT_MESSAGE =
  "That's 5 new sets of places for this search. Save this trip, or start a new search for more.";

export type CityCallCookie = { key: string; n: number };

export function readCityCalls(raw: string | undefined, searchKey: string): number {
  try {
    const parsed = JSON.parse(raw ?? '') as CityCallCookie;
    if (parsed.key !== searchKey) return 0;
    const n = Number(parsed.n);
    return Number.isFinite(n) && n > 0 ? Math.min(MAX_CITY_REFRESHES, n) : 0;
  } catch {
    return 0;
  }
}

export function nextCityCalls(current: number): { allowed: boolean; count: number } {
  if (current >= MAX_CITY_REFRESHES) return { allowed: false, count: current };
  return { allowed: true, count: current + 1 };
}

export function cityLabel(stop: { city?: string; destination: string }): string {
  return (stop.city || stop.destination.split(',')[0] || '').trim();
}

export function pickedToken(stop: {
  city?: string;
  destination: string;
  country?: string;
}): string {
  const city = cityLabel(stop);
  const country = (stop.country || '').trim();
  return country ? `${city}~${country}` : city;
}

export function parsePickedParam(
  raw: string | null
): Array<{ city: string; country: string }> {
  if (!raw) return [];
  const out: Array<{ city: string; country: string }> = [];
  for (const part of raw.split('|')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const [city, ...rest] = trimmed.split('~');
    const name = city.trim();
    if (!name) continue;
    out.push({ city: name, country: rest.join('~').trim() });
  }
  return out;
}

export function replaceCardIds<T extends { id: string }>(
  board: T[],
  idsToReplace: string[],
  incoming: T[]
): T[] {
  const queue = [...incoming];
  const idSet = new Set(idsToReplace);
  return board.map((card) => {
    if (!idSet.has(card.id)) return card;
    return queue.shift() ?? card;
  });
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'place';
}

export function stopFromNearby(place: NearbyPlace, order: number): TripStop {
  const country = englishCountryName(place.country) || place.country;
  const name = cleanCityName(place.name);
  return {
    id: `more-${slug(name)}-${order}`,
    city: name,
    country,
    destination: `${name}, ${country}`,
    startDate: '',
    endDate: '',
    order,
  };
}

const NON_CITY: PlaceSuggestion['type'][] = ['Country', 'Continent', 'Region'];

export function stopFromOwnPlace(place: PlaceSuggestion, order: number): TripStop | null {
  const city = place.city?.trim();
  const country = englishCountryName(place.country) || place.country?.trim();
  if (!city || !country) return null;
  if (place.type && NON_CITY.includes(place.type)) return null;
  return {
    id: `own-${slug(city)}`,
    city,
    country,
    destination: `${city}, ${country}`,
    startDate: '',
    endDate: '',
    order,
    lat: place.lat,
    lng: place.lng,
  };
}

export function applyPickedToBoard(
  board: TripStop[],
  picked: Array<{ city: string; country: string }>
): { board: TripStop[]; selectedIds: string[] } {
  const next = board.map((stop) => ({ ...stop }));
  const selected: string[] = [];

  for (const item of picked) {
    if (selected.length >= MAX_SELECTED_CITIES) break;
    const found = next.find(
      (stop) => cityLabel(stop).toLowerCase() === item.city.toLowerCase()
    );
    if (found) {
      if (!selected.includes(found.id)) selected.push(found.id);
      continue;
    }
    const country = item.country || undefined;
    const stop: TripStop = {
      id: `own-${slug(item.city)}`,
      city: item.city,
      country,
      destination: country ? `${item.city}, ${country}` : item.city,
      startDate: '',
      endDate: '',
      order: next.length,
    };
    next.push(stop);
    selected.push(stop.id);
  }

  return { board: next, selectedIds: selected };
}
