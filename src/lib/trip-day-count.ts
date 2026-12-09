/**
 * How many itinerary days a stop should have, and how those days are labeled.
 * Nights are the nights you sleep. The trip's last morning (checkout) is a day too.
 * A middle stop does not get that extra morning — it is the next city's first day.
 */

import { isoAddDays, nightsBetween } from '@/lib/trip-stops';
import type { TripStop } from '@/types/trip';

export function nightsLabel(count: number): string {
  const n = Math.max(0, Math.round(count));
  return `${n} night${n === 1 ? '' : 's'}`;
}

/** Days to generate for a stop. The final stop includes the checkout morning. */
export function itineraryDaysForStop(nights: number, isLastStop: boolean): number {
  const n = Math.max(0, Math.round(nights));
  if (isLastStop) return Math.max(1, n + 1);
  return Math.max(1, n);
}

/**
 * Highest day_index to keep after a stop edit.
 * A stop that is no longer last drops the checkout morning. The last stop keeps it.
 * Zero-night stops are left alone (limit 0 means "do not trim").
 */
export function keptDayIndexLimit(nights: number, isLastStop: boolean): number {
  const n = Math.max(0, Math.round(nights));
  if (n < 1) return 0;
  return isLastStop ? n + 1 : n;
}

export function generationDayCount(input: {
  nights: number;
  isLastStop?: boolean;
  dayCount?: number;
  departureDayOnly?: boolean;
}): number {
  if (input.departureDayOnly) return 1;
  if (input.dayCount != null && Number.isFinite(input.dayCount)) {
    return Math.max(1, Math.round(input.dayCount));
  }
  return itineraryDaysForStop(input.nights, !!input.isLastStop);
}

/** Checkout morning for a stop. Prefers the stored end date the hub already shows. */
export function checkoutChipDate(
  stop: { startDate?: string; endDate?: string; nights?: number },
  tripStart?: string
): string {
  if (stop.endDate) return stop.endDate;
  const start = stop.startDate || tripStart || '';
  const nights =
    typeof stop.nights === 'number' && Number.isFinite(stop.nights)
      ? Math.max(0, Math.round(stop.nights))
      : 0;
  if (!start || nights <= 0) return '';
  return isoAddDays(start, nights);
}

/** Dates of the nights you sleep: check-in through the day before checkout. */
export function nightChipIsoDates(
  stop: { startDate?: string; endDate?: string; nights?: number },
  tripStart?: string
): string[] {
  const start = stop.startDate || tripStart || '';
  const checkout = checkoutChipDate(stop, tripStart);
  if (!start || !checkout) return [];
  const nights = Math.max(0, nightsBetween(start, checkout));
  return Array.from({ length: nights }, (_, i) => isoAddDays(start, i));
}

type DayRef = { id: string; stop_id: string; day_index: number; date?: string | null };

/** Day 1..N across the whole trip, in stop order. Does not rewrite stored day_index. */
export function tripDayNumberById(stops: Array<{ id: string }>, days: DayRef[]): Map<string, number> {
  const ordered = stops.flatMap((stop) =>
    days
      .filter((d) => d.stop_id === stop.id)
      .sort((a, b) => a.day_index - b.day_index)
  );
  return new Map(ordered.map((day, index) => [day.id, index + 1]));
}

/**
 * Saved plans that stop the night before checkout. Used to offer "Plan your last day"
 * without regenerating the days that are already written.
 */
export function lastStopNeedsDepartureDay(stops: TripStop[], days: DayRef[]): boolean {
  if (stops.length === 0) return false;
  const last = stops[stops.length - 1];
  const stopDays = days.filter((d) => d.stop_id === last.id);
  if (stopDays.length === 0) return false;
  const nights =
    typeof last.nights === 'number' && Number.isFinite(last.nights)
      ? Math.max(0, Math.round(last.nights))
      : last.startDate && last.endDate
        ? Math.max(0, nightsBetween(last.startDate, last.endDate))
        : 0;
  const checkout = checkoutChipDate(last);
  if (checkout && stopDays.some((d) => d.date === checkout)) return false;
  if (stopDays.some((d) => d.day_index >= nights + 1)) return false;
  return Boolean(checkout);
}
