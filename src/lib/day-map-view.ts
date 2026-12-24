/**
 * Day-map rules: which city a day belongs to, which block pins count,
 * how far to zoom, and when a tapped day may be replaced by scrolling.
 */

import { kmBetween } from '@/lib/geocode-itinerary-block';
import { storedStopCoords } from '@/lib/place-confirmation';
import type { TripStop } from '@/types/trip';

/** Pins closer than this belong to a normal day in town. */
export const DAY_MAP_LOCAL_KM = 8;
/** Pins within this distance of their stop stay on the day map. */
export const DAY_MAP_DAY_TRIP_KM = 100;
/** Past 100 km, two pins this close can stay as one outing. */
export const DAY_MAP_CLUSTER_KM = 15;
/** Street-level zoom for one pin. Nearby pins fit up to this zoom. */
export const DAY_MAP_STREET_ZOOM = 15;

export interface DayMapLatLng {
  lat: number;
  lng: number;
}

export interface DayMapCityPin {
  lat: number;
  lon: number;
  city: string;
}

export function blockPinFitsStop(
  block: DayMapLatLng,
  stop: DayMapLatLng | null | undefined
): boolean {
  if (!stop) return true;
  return kmBetween(stop, block) <= DAY_MAP_DAY_TRIP_KM;
}

function pinNearOtherStop(
  pin: DayMapLatLng,
  otherStops: DayMapLatLng[]
): boolean {
  return otherStops.some((stop) => kmBetween(stop, pin) <= DAY_MAP_DAY_TRIP_KM);
}

function pinHasNearbySibling(
  pin: DayMapLatLng,
  index: number,
  pins: Array<DayMapLatLng | null>
): boolean {
  return pins.some(
    (other, otherIndex) =>
      otherIndex !== index &&
      other != null &&
      kmBetween(pin, other) <= DAY_MAP_CLUSTER_KM
  );
}

/**
 * Keep a pin within 100 km of its stop. Past that, keep a cluster of two
 * or more pins, unless those pins sit near a different stop on the trip.
 */
export function dayPinFitsStop(
  pin: DayMapLatLng,
  index: number,
  pins: Array<DayMapLatLng | null>,
  stop: DayMapLatLng | null | undefined,
  otherStops: DayMapLatLng[] = []
): boolean {
  if (!stop) return true;
  if (blockPinFitsStop(pin, stop)) return true;
  if (pinNearOtherStop(pin, otherStops)) return false;
  return pinHasNearbySibling(pin, index, pins);
}

export function dayMapSpanKm(points: DayMapLatLng[]): number {
  let span = 0;
  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      span = Math.max(span, kmBetween(points[i], points[j]));
    }
  }
  return span;
}

export type DayMapCamera =
  | { kind: 'street'; lat: number; lng: number; zoom: number }
  | { kind: 'fit'; maxZoom: number };

/** Street zoom for one pin. Fit every pin on a multi-stop day, and zoom out only for a real outing. */
export function dayMapCamera(points: DayMapLatLng[]): DayMapCamera | null {
  if (points.length === 0) return null;
  if (points.length === 1) {
    return {
      kind: 'street',
      lat: points[0].lat,
      lng: points[0].lng,
      zoom: DAY_MAP_STREET_ZOOM,
    };
  }
  const span = dayMapSpanKm(points);
  return { kind: 'fit', maxZoom: span <= DAY_MAP_LOCAL_KM ? DAY_MAP_STREET_ZOOM : 12 };
}

export function cityPinForDay(
  stops: TripStop[],
  stopId: string | null | undefined,
  routePins: Array<{ stopId: string; lat: number; lon: number; city: string }> = []
): { stop: TripStop | null; cityPin: DayMapCityPin | null; anchor: DayMapLatLng | null } {
  const stop = stopId ? stops.find((item) => item.id === stopId) ?? null : null;
  if (!stop) return { stop: null, cityPin: null, anchor: null };
  const city =
    stop.city?.trim() || stop.destination.split(',')[0]?.trim() || 'Stop';
  const stored = storedStopCoords(stop);
  if (stored) {
    return {
      stop,
      cityPin: { lat: stored.lat, lon: stored.lon, city },
      anchor: { lat: stored.lat, lng: stored.lon },
    };
  }
  const routePin = routePins.find((pin) => pin.stopId === stop.id);
  if (!routePin) return { stop, cityPin: null, anchor: null };
  return {
    stop,
    cityPin: { lat: routePin.lat, lon: routePin.lon, city: routePin.city || city },
    anchor: { lat: routePin.lat, lng: routePin.lon },
  };
}

/** A tapped day stays selected until the person scrolls the itinerary. */
export function dayIdAfterScroll(input: {
  lockedDayId: string | null;
  visibleDayId: string | null;
  currentDayId: string | null;
}): string | null {
  if (input.lockedDayId) return input.lockedDayId;
  return input.visibleDayId || input.currentDayId;
}

/** Day whose heading sits closest under the map, among days still on screen. */
export function dayIdNearestMap(
  days: Array<{ id: string; top: number; bottom: number }>,
  mapBottom: number
): string | null {
  let bestId: string | null = null;
  let best = Number.POSITIVE_INFINITY;
  for (const day of days) {
    if (day.bottom <= mapBottom || day.top >= mapBottom + 280) continue;
    const distance = Math.abs(day.top - mapBottom);
    if (distance < best) {
      best = distance;
      bestId = day.id;
    }
  }
  return bestId;
}
