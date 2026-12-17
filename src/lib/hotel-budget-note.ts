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

export function hotelBudgetNote(estimate: number | null, budget: number | null | undefined): string | null {
  if (estimate == null || budget == null || budget <= 0) return null;
  if (estimate <= budget) return null;
  const money = (amount: number) => `$${amount.toLocaleString('en-US')}`;
  return `Hotels alone are about ${money(estimate)} at mid-range prices, more than your ${money(budget)} budget — consider raising it.`;
}
