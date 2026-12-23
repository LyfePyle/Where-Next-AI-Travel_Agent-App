import { fingerprintFromStopsJson, stopSetFingerprint } from '@/lib/trip-stops';
import type { TripStop } from '@/types/trip';

export type SavedTripRow = {
  id: string;
  title?: string | null;
  destination?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  stops?: unknown;
};

export type IncomingSavedTrip = {
  title: string;
  destination: string;
  startDate?: string | null;
  endDate?: string | null;
  stops?: TripStop[] | null;
};

function day(value: string | null | undefined): string {
  return (value || '').trim().slice(0, 10);
}

function placeKey(value: string | null | undefined): string {
  return (value || '').trim().toLowerCase();
}

function titleKey(value: string | null | undefined): string {
  return (value || '').trim().toLowerCase();
}

/** Same stops, or the same single destination, and the same dates. */
export function isExactSavedDuplicate(existing: SavedTripRow, incoming: IncomingSavedTrip): boolean {
  const sameDates =
    day(existing.start_date) === day(incoming.startDate) &&
    day(existing.end_date) === day(incoming.endDate) &&
    Boolean(day(incoming.startDate) || day(incoming.endDate));
  if (!sameDates) return false;

  const incomingStops = incoming.stops?.length ? stopSetFingerprint(incoming.stops) : '';
  const existingStops = fingerprintFromStopsJson(existing.stops);
  if (incomingStops && existingStops) return incomingStops === existingStops;
  if (incomingStops || existingStops) return false;
  return placeKey(existing.destination) === placeKey(incoming.destination);
}

export function findExactSavedDuplicate(
  trips: SavedTripRow[],
  incoming: IncomingSavedTrip
): SavedTripRow | null {
  return trips.find((trip) => isExactSavedDuplicate(trip, incoming)) ?? null;
}

function monthYear(startDate: string | null | undefined): string {
  const raw = day(startDate);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return '';
  const date = new Date(`${raw}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Keep the wanted title unless another saved trip already uses it. */
export function distinctSavedTitle(
  wanted: string,
  existingTitles: Array<string | null | undefined>,
  startDate?: string | null
): string {
  const base = wanted.trim() || 'Your Trip';
  const taken = new Set(existingTitles.map(titleKey).filter(Boolean));
  if (!taken.has(titleKey(base))) return base;

  const stamp = monthYear(startDate);
  const dated = stamp ? `${base} (${stamp})` : base;
  if (!taken.has(titleKey(dated))) return dated;

  for (let n = 2; n < 100; n += 1) {
    const next = `${dated} ${n}`;
    if (!taken.has(titleKey(next))) return next;
  }
  return `${dated} ${Date.now()}`;
}
