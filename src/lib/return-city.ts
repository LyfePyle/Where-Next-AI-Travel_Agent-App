/**
 * Where the trip flies home from. This is a trip field, not a stop.
 * A last stop that repeats an earlier city with 0 or 1 night is this field.
 */

import { nightsOnStop } from '@/lib/split-stop-nights';
import { applyStopNights } from '@/lib/split-stop-nights';
import type { TripStop } from '@/types/trip';

export interface ReturnCity {
  city: string;
  country: string;
  lat: number | null;
  lng: number | null;
}

export function cityKey(label: string | null | undefined): string {
  return (label ?? '').split(',')[0]?.trim().toLowerCase() ?? '';
}

export function sameCity(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = cityKey(a);
  const right = cityKey(b);
  return Boolean(left) && left === right;
}

/** "fly home from Budapest", "return from Budapest", "flights from budapest return". */
export function parseReturnCity(text: string | null | undefined): string | null {
  const raw = (text ?? '').trim();
  if (!raw) return null;
  const patterns = [
    /fly(?:ing)?\s+home\s+from\s+([A-Za-z][A-Za-z .'-]{1,40}?)(?=\s*(?:,|\.|$|and\b|with\b|on\b))/i,
    /return(?:ing)?\s+from\s+([A-Za-z][A-Za-z .'-]{1,40}?)(?=\s*(?:,|\.|$|and\b|with\b))/i,
    /flights?\s+from\s+([A-Za-z][A-Za-z .'-]{1,40}?)\s+return\b/i,
    /open[-\s]?jaw(?:\s+(?:from|via))?\s+([A-Za-z][A-Za-z .'-]{1,40}?)(?=\s*(?:,|\.|$))/i,
  ];
  for (const pattern of patterns) {
    const match = raw.match(pattern);
    const city = match?.[1]?.trim().replace(/\s+return$/i, '');
    if (city) return city.replace(/\b\w/g, (letter) => letter.toUpperCase());
  }
  return null;
}

export function namedReturnCity(
  city: string,
  stops: Array<{ city?: string; destination?: string; country?: string; lat?: number; lng?: number }>
): ReturnCity {
  const match = stops.find((stop) => sameCity(stop.city || stop.destination, city));
  return {
    city: city.trim(),
    country: match?.country ?? '',
    lat: typeof match?.lat === 'number' ? match.lat : null,
    lng: typeof match?.lng === 'number' ? match.lng : null,
  };
}

export function returnCityFromTrip(trip: {
  preferences?: unknown;
  stops?: Array<{ city?: string; destination?: string; country?: string; lat?: number; lng?: number }>;
}): ReturnCity | null {
  const prefs = trip.preferences && typeof trip.preferences === 'object'
    ? (trip.preferences as Record<string, unknown>)
    : null;
  const stored = prefs?.returnFrom;
  if (stored && typeof stored === 'object') {
    const row = stored as Record<string, unknown>;
    const city = typeof row.city === 'string' ? row.city.trim() : '';
    if (city) {
      return {
        city,
        country: typeof row.country === 'string' ? row.country : '',
        lat: typeof row.lat === 'number' ? row.lat : null,
        lng: typeof row.lng === 'number' ? row.lng : null,
      };
    }
  }
  const parsed = parseReturnCity(
    typeof prefs?.additionalDetails === 'string' ? prefs.additionalDetails : ''
  );
  if (!parsed) return null;
  return namedReturnCity(parsed, trip.stops ?? []);
}

export function adjacentRepeat(stops: Array<{ city?: string; destination?: string }>): boolean {
  for (let i = 1; i < stops.length; i += 1) {
    if (sameCity(stops[i - 1].city || stops[i - 1].destination, stops[i].city || stops[i].destination)) {
      return true;
    }
  }
  return false;
}

/**
 * A repeated last stop with 0 or 1 night is the flight home, not a stay.
 * Its night, if any, goes to the stop before it so the trip length stays.
 */
export function settleReturnStop(
  stops: TripStop[],
  tripStart: string
): { stops: TripStop[]; returnFrom: ReturnCity | null; note: string | null } {
  if (stops.length < 2) return { stops, returnFrom: null, note: null };
  const last = stops[stops.length - 1];
  const lastCity = last.city || last.destination;
  const earlier = stops.slice(0, -1).some((stop) => sameCity(stop.city || stop.destination, lastCity));
  const nights = nightsOnStop(last);
  if (!earlier || nights > 1) return { stops, returnFrom: null, note: null };

  const kept = stops.slice(0, -1);
  const nightsList = kept.map((stop) => nightsOnStop(stop));
  if (nights > 0) nightsList[nightsList.length - 1] += nights;
  const next = tripStart ? applyStopNights(kept, nightsList, tripStart) : kept;
  const city = (last.city || last.destination.split(',')[0] || '').trim();
  return {
    stops: next,
    returnFrom: {
      city,
      country: last.country ?? '',
      lat: typeof last.lat === 'number' ? last.lat : null,
      lng: typeof last.lng === 'number' ? last.lng : null,
    },
    note: `We'll fly you home from ${city}.`,
  };
}

export function flyHomeNote(returnFrom: ReturnCity | null, lastStopCity: string | null | undefined): string | null {
  if (!returnFrom?.city) return null;
  if (sameCity(returnFrom.city, lastStopCity)) return null;
  return `We'll fly you home from ${returnFrom.city}.`;
}
