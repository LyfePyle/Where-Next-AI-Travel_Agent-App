import {
  applyStayTierToSuggestions,
  budgetFitHeadline,
  budgetFitState,
  groundTravelUsd,
  heuristicFlightsUsd,
  planCostBreakdown,
  stayTierFromPreferences,
  type StayTier,
} from '@/lib/budget-fit';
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

function flightBandIsPartyTotal(suggestions: unknown): boolean {
  const { overview } = parseStoredSuggestions(suggestions);
  if (overview.flightBandScope === 'party') return true;
  if (!suggestions || typeof suggestions !== 'object') return false;
  const raw = suggestions as Record<string, unknown>;
  if (raw.flightBandScope === 'party') return true;
  const nested = raw.overview;
  if (nested && typeof nested === 'object') {
    return (nested as Record<string, unknown>).flightBandScope === 'party';
  }
  return false;
}

/**
 * Midpoint of the saved flightBand.
 * New trips store the party total. Older trips stored a per-person round-trip.
 */
export function flightsEstimateUsd(suggestions: unknown): number | null {
  const { overview } = parseStoredSuggestions(suggestions);
  const mid = bandMid(overview.flightBand);
  return mid != null ? Math.round(mid) : null;
}

/** Party flight total. Multiplies older per-person bands by the traveller count. */
export function flightsForPartyUsd(suggestions: unknown, travelers: number): number | null {
  const mid = flightsEstimateUsd(suggestions);
  if (mid == null) return null;
  if (flightBandIsPartyTotal(suggestions)) return mid;
  const count = Math.max(1, Math.round(travelers) || 1);
  return mid * count;
}

export function fittedSuggestionsForTrip(
  suggestions: unknown,
  stops: TripStop[],
  preferences: unknown
): unknown {
  return applyStayTierToSuggestions(suggestions, stops, stayTierFromPreferences(preferences));
}

export function tripPlanCosts(input: {
  stops: TripStop[];
  suggestions: unknown;
  travelers: number;
  preferences?: unknown;
  origin?: string | null;
  returnFrom?: { city?: string | null; country?: string | null } | string | null;
}) {
  const stayTier: StayTier = stayTierFromPreferences(input.preferences);
  const fitted = fittedSuggestionsForTrip(input.suggestions, input.stops, input.preferences);
  const storedFlights = flightsForPartyUsd(fitted, input.travelers);
  const routeFlights = heuristicFlightsUsd(
    input.stops,
    input.travelers,
    input.origin,
    input.returnFrom
  );
  const ground = groundTravelUsd(input.stops, input.travelers, input.origin, input.returnFrom);
  const breakdown = planCostBreakdown({
    stops: input.stops,
    travelers: input.travelers,
    flightsUsd: ground != null ? ground : routeFlights > 0 ? routeFlights : storedFlights,
    stayTier,
    origin: input.origin,
    returnFrom: input.returnFrom,
  });
  return { stayTier, fitted, storedFlights, breakdown };
}

/**
 * Warn when the plan total is over the saved budget.
 * Uses flights for the whole party, stays, and daily costs.
 */
export function hotelBudgetNote(
  hotels: number | null,
  budget: number | null | undefined,
  flights?: number | null,
  daily?: number | null
): string | null {
  if (budget == null || budget <= 0) return null;
  const hotel = hotels != null && hotels > 0 ? Math.round(hotels) : 0;
  const flight = flights != null && flights > 0 ? Math.round(flights) : 0;
  const extras = daily != null && daily > 0 ? Math.round(daily) : 0;
  const total = hotel + flight + extras;
  if (total <= 0 || total <= budget) return null;
  return budgetFitHeadline({
    budget: Math.round(budget),
    planTotal: total,
    overBy: total - Math.round(budget),
    raiseTo: total,
    shortenToNights: null,
    budgetNightly: 0,
    stayTier: 'mid',
    flightsLengthNote: null,
    breakdown: { flights: flight, stays: hotel, daily: extras, total },
  });
}

export function tripBudgetFitNote(input: {
  stops: TripStop[];
  suggestions: unknown;
  travelers: number;
  budget: number | null | undefined;
  preferences?: unknown;
  origin?: string | null;
  returnFrom?: { city?: string | null; country?: string | null } | string | null;
}): string | null {
  const { breakdown, stayTier } = tripPlanCosts(input);
  const state = budgetFitState({
    budget: input.budget,
    stops: input.stops,
    travelers: input.travelers,
    flightsUsd: breakdown.flights,
    stayTier,
    origin: input.origin,
    returnFrom: input.returnFrom,
  });
  return state ? budgetFitHeadline(state) : null;
}
