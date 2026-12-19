import {
  getStopPreviewForDestination,
  parseStoredSuggestions,
} from '@/lib/trip-preview';
import { deriveNightsFromStop } from '@/lib/trip-stops';
import type { TripStop } from '@/types/trip';

function bandMid(band?: { min?: number; max?: number } | null): number | undefined {
  const min = band?.min;
  const max = band?.max;
  if (min != null && min > 0 && max != null && max > 0) return (min + max) / 2;
  if (min != null && min > 0) return min;
  if (max != null && max > 0) return max;
  return undefined;
}

/** Nights times the middle of each stop's hotel range. */
export function hotelsAloneUsd(stops: TripStop[], suggestions: unknown): number | null {
  const { overview, stopPreviews } = parseStoredSuggestions(suggestions);
  let total = 0;
  let any = false;
  for (const stop of stops) {
    const nights = deriveNightsFromStop(stop);
    if (nights <= 0) continue;
    const preview =
      getStopPreviewForDestination(stopPreviews, stop.destination) ??
      (stop.city ? getStopPreviewForDestination(stopPreviews, stop.city) : undefined);
    const mid =
      bandMid(preview?.hotelBand) ??
      (stopPreviews.length === 0 ? bandMid(overview.hotelBand) : undefined);
    if (mid == null || mid <= 0) continue;
    total += nights * mid;
    any = true;
  }
  return any ? Math.round(total) : null;
}

/**
 * Midpoint of the saved flightBand. The suggestions prompt asks for this
 * as a per-person round-trip guess for the whole trip, not a live fare
 * and not a separate price for each domestic hop.
 */
export function flightsEstimateUsd(suggestions: unknown): number | null {
  const { overview } = parseStoredSuggestions(suggestions);
  const mid = bandMid(overview.flightBand);
  return mid != null ? Math.round(mid) : null;
}

/** Per-person flight midpoint times the party size. */
export function flightsForPartyUsd(suggestions: unknown, travelers: number): number | null {
  const perPerson = flightsEstimateUsd(suggestions);
  if (perPerson == null) return null;
  const count = Math.max(1, Math.round(travelers) || 1);
  return perPerson * count;
}

/**
 * Warn when hotels plus the party flight estimate are over the saved budget.
 * Flights are omitted when this trip has no flight range, so a hotel-only
 * trip still warns on hotels alone.
 */
export function hotelBudgetNote(
  hotels: number | null,
  budget: number | null | undefined,
  flights?: number | null
): string | null {
  if (budget == null || budget <= 0) return null;
  const hotel = hotels != null && hotels > 0 ? Math.round(hotels) : 0;
  const flight = flights != null && flights > 0 ? Math.round(flights) : 0;
  const total = hotel + flight;
  if (total <= 0 || total <= budget) return null;
  const money = (amount: number) => `$${amount.toLocaleString('en-US')}`;
  if (hotel > 0 && flight > 0) {
    return `Hotels and flights are about ${money(total)}, more than your ${money(budget)} budget. Consider raising it.`;
  }
  if (hotel > 0) {
    return `Hotels alone are about ${money(hotel)} at mid-range prices, more than your ${money(budget)} budget — consider raising it.`;
  }
  return `Flights are about ${money(flight)}, more than your ${money(budget)} budget. Consider raising it.`;
}
