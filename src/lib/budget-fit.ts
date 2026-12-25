/**
 * Planning costs that can be compared with the trip budget.
 * Hotel ranges come from a destination price tier, not a leftover-budget squeeze.
 */

import { AIRPORT_COORDS } from '@/lib/airport-coords';
import { routeFlightsUsd } from '@/lib/flight-estimate';
import { knownAirportCode } from '@/lib/flight-airports';
import { distanceKm } from '@/lib/geocode-place';
import { coordsForStop } from '@/lib/itinerary-coords';
import { lookupIslandPlace } from '@/lib/island-places';
import { deriveTravelScope, recognizePlace, suggestTripLegs } from '@/lib/trip-context';
import { deriveNightsFromStop } from '@/lib/trip-stops';
import { continentOfPlace, LONG_LEG_KM } from '@/lib/travel-reach';
import {
  parseStoredSuggestions,
  type StopPreview,
  type StoredSuggestions,
  type TripPreview,
} from '@/lib/trip-preview';
import type { TripStop } from '@/types/trip';

export type StayTier = 'budget' | 'mid' | 'upscale';

export type HotelBand = { min: number; max: number; style: string; area: string };

type CostRegion =
  | 'indonesia'
  | 'central-europe'
  | 'western-europe'
  | 'north-america'
  | 'default';

const REGION_HOTELS: Record<CostRegion, Record<StayTier, HotelBand>> = {
  indonesia: {
    budget: { min: 45, max: 75, style: 'Budget stay', area: 'guesthouse or private room' },
    mid: { min: 90, max: 150, style: 'Mid-range', area: 'comfortable hotel' },
    upscale: { min: 170, max: 280, style: 'Upscale', area: 'resort or boutique' },
  },
  'central-europe': {
    budget: { min: 45, max: 70, style: 'Budget stay', area: 'hostel private room or simple hotel' },
    mid: { min: 90, max: 140, style: 'Mid-range', area: 'central hotel' },
    upscale: { min: 170, max: 250, style: 'Upscale', area: 'central boutique' },
  },
  'western-europe': {
    budget: { min: 60, max: 95, style: 'Budget stay', area: 'simple hotel or private room' },
    mid: { min: 120, max: 180, style: 'Mid-range', area: 'central hotel' },
    upscale: { min: 220, max: 340, style: 'Upscale', area: 'central boutique' },
  },
  'north-america': {
    budget: { min: 70, max: 110, style: 'Budget stay', area: 'simple hotel' },
    mid: { min: 130, max: 190, style: 'Mid-range', area: 'central hotel' },
    upscale: { min: 230, max: 360, style: 'Upscale', area: 'central boutique' },
  },
  default: {
    budget: { min: 40, max: 65, style: 'Budget stay', area: 'simple hotel or private room' },
    mid: { min: 90, max: 140, style: 'Mid-range', area: 'central hotel' },
    upscale: { min: 170, max: 260, style: 'Upscale', area: 'central boutique' },
  },
};

/** Food, local transport, and activities, per person per day. */
const REGION_DAILY: Record<CostRegion, number> = {
  indonesia: 40,
  'central-europe': 75,
  'western-europe': 95,
  'north-america': 110,
  default: 70,
};

/** Round-trip flight guess per person from a North American home city. */
const REGION_FLIGHT_PP: Record<CostRegion, number> = {
  indonesia: 1400,
  'central-europe': 1200,
  'western-europe': 1250,
  'north-america': 450,
  default: 1100,
};

const TIER_STYLE: Record<StayTier, string> = {
  budget: 'Budget stay',
  mid: 'Mid-range',
  upscale: 'Upscale',
};

function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function costRegionForPlace(label: string | null | undefined): CostRegion {
  const text = fold(label ?? '');
  if (
    /\b(indonesia|bali|ubud|uluwatu|canggu|lombok|gili|lembongan|penida|flores|labuan|borneo|sulawesi|manado|bunaken|jakarta|java)\b/.test(
      text
    )
  ) {
    return 'indonesia';
  }
  if (
    /\b(hungary|budapest|slovakia|bratislava|austria|vienna|czech|prague|poland|krakow|slovenia|ljubljana)\b/.test(
      text
    )
  ) {
    return 'central-europe';
  }
  if (
    /\b(france|paris|italy|rome|spain|barcelona|portugal|lisbon|germany|berlin|netherlands|amsterdam|switzerland|greece|athens|uk|london|england|ireland)\b/.test(
      text
    )
  ) {
    return 'western-europe';
  }
  if (
    /\b(canada|vancouver|victoria|tofino|ucluelet|whistler|nanaimo|banff|calgary|jasper|usa|united states|mexico|toronto|new york)\b/.test(
      text
    )
  ) {
    return 'north-america';
  }
  return 'default';
}

function stopLabel(stop: { destination?: string; city?: string; country?: string }): string {
  return [stop.city, stop.destination, stop.country].filter(Boolean).join(' ');
}

export function hotelBandForPlace(label: string, tier: StayTier = 'mid'): HotelBand {
  return { ...REGION_HOTELS[costRegionForPlace(label)][tier] };
}

export function hotelBandMid(band: { min: number; max: number }): number {
  return (band.min + band.max) / 2;
}

export function stayTierFromPreferences(preferences: unknown): StayTier {
  if (!preferences || typeof preferences !== 'object') return 'mid';
  const tier = (preferences as Record<string, unknown>).stayTier;
  if (tier === 'budget' || tier === 'mid' || tier === 'upscale') return tier;
  return 'mid';
}

export function nightsOnStops(stops: Array<{ nights?: number; startDate?: string; endDate?: string }>): number {
  return stops.reduce((sum, stop) => sum + Math.max(0, deriveNightsFromStop(stop as TripStop)), 0);
}

export function staysEstimateUsd(
  stops: Array<{ destination?: string; city?: string; country?: string; nights?: number; startDate?: string; endDate?: string }>,
  tier: StayTier = 'mid'
): number {
  let total = 0;
  for (const stop of stops) {
    const nights = Math.max(0, deriveNightsFromStop(stop as TripStop));
    if (nights <= 0) continue;
    total += nights * hotelBandMid(hotelBandForPlace(stopLabel(stop), tier));
  }
  return Math.round(total);
}

export function dailyCostsUsd(
  stops: Array<{ destination?: string; city?: string; country?: string; nights?: number; startDate?: string; endDate?: string }>,
  travelers: number
): number {
  const party = Math.max(1, Math.round(travelers) || 1);
  let total = 0;
  for (const stop of stops) {
    const nights = Math.max(0, deriveNightsFromStop(stop as TripStop));
    if (nights <= 0) continue;
    total += nights * REGION_DAILY[costRegionForPlace(stopLabel(stop))] * party;
  }
  return Math.round(total);
}

function stopPlace(stop: { destination?: string; city?: string; country?: string }): string {
  return stop.destination || [stop.city, stop.country].filter(Boolean).join(', ');
}

/** Local coordinates only. A missing town is unknown, not a drive from home. */
export function knownPlaceCoord(label: string | null | undefined): { lat: number; lng: number } | null {
  const raw = (label || '').trim();
  if (!raw) return null;
  const island = lookupIslandPlace(raw);
  if (island) return { lat: island.lat, lng: island.lng };
  const city = raw.split(',')[0]?.trim() || raw;
  const country = raw.split(',').slice(1).join(',').trim();
  const itinerary = coordsForStop(city, country) ?? coordsForStop(city, '');
  if (itinerary) return { lat: itinerary.lat, lng: itinerary.lon };
  const known = recognizePlace(raw);
  const airport = known?.airport || knownAirportCode(raw);
  const airportCoord = airport ? AIRPORT_COORDS[airport] : null;
  if (airportCoord) return { lat: airportCoord.lat, lng: airportCoord.lng };
  return null;
}

function internationalGroundIsReal(
  home: string,
  stops: Array<{ destination?: string; city?: string; country?: string }>
): boolean {
  const homeCoord = knownPlaceCoord(home);
  if (!homeCoord) return false;
  const points = [home, ...stops.map(stopPlace), home];
  const coords = points.map((label) => knownPlaceCoord(label));
  if (coords.some((coord) => !coord)) return false;
  for (let i = 0; i < points.length - 1; i += 1) {
    const from = coords[i]!;
    const to = coords[i + 1]!;
    const km = distanceKm({ lat: from.lat, lon: from.lng }, { lat: to.lat, lon: to.lng });
    if (km > LONG_LEG_KM) return false;
    const fromContinent = continentOfPlace(points[i]);
    const toContinent = continentOfPlace(points[i + 1]);
    if (fromContinent && toContinent && fromContinent !== toContinent) return false;
  }
  return true;
}

/** Ferry, fuel, or a transfer when the trip never needs a flight. Null means fly. */
export function groundTravelUsd(
  stops: Array<{ destination?: string; city?: string; country?: string }>,
  travelers: number,
  origin?: string | null,
  returnFrom?: { city?: string | null; country?: string | null } | string | null
): number | null {
  const home = origin?.trim() ?? '';
  if (!home || stops.length === 0) return null;
  const scope = deriveTravelScope({
    originLabel: home,
    stops: stops.map((stop) => ({
      city: stop.city,
      country: stop.country,
      destination: stopPlace(stop),
    })),
  });
  if (scope === 'local') return 0;
  if (scope == null) return null;
  if (scope === 'international' && !internationalGroundIsReal(home, stops)) return null;
  const returnCity =
    typeof returnFrom === 'string'
      ? returnFrom
      : returnFrom?.city
        ? [returnFrom.city, returnFrom.country].filter(Boolean).join(', ')
        : '';
  const legs = suggestTripLegs({
    originLabel: home,
    stops: stops.map((stop, index) => ({
      id: `stop-${index}`,
      city: stop.city,
      country: stop.country,
      destination: stopPlace(stop),
    })),
    scope,
    returnFrom: returnCity ? { city: returnCity } : null,
  });
  if (legs.length === 0 || legs.some((leg) => leg.mode === 'fly')) return null;
  const party = Math.max(1, Math.round(travelers) || 1);
  let total = 0;
  for (const leg of legs) {
    if (leg.mode === 'ferry') total += 55 + 45 * party;
    else total += 40;
  }
  return Math.round(total);
}

export function heuristicFlightsUsd(
  stops: Array<{ destination?: string; city?: string; country?: string }>,
  travelers: number,
  origin?: string | null,
  returnFrom?: { city?: string | null; country?: string | null } | string | null
): number {
  const ground = groundTravelUsd(stops, travelers, origin, returnFrom);
  if (ground != null) return ground;
  const routed = routeFlightsUsd({ origin, stops, travelers, returnFrom });
  if (routed != null && routed > 0) return routed;
  const party = Math.max(1, Math.round(travelers) || 1);
  const regions = stops.map((stop) => costRegionForPlace(stopLabel(stop)));
  const main = regions.find((region) => region !== 'default') ?? 'default';
  const originRegion = costRegionForPlace(origin);
  let perPerson = REGION_FLIGHT_PP[main];
  if (originRegion === main && main === 'north-america') perPerson = 350;
  const unique = new Set(regions.filter((region) => region !== 'default'));
  if (unique.size > 1 || stops.length >= 4) perPerson += main === 'indonesia' ? 180 : 80;
  return Math.round(perPerson * party);
}

export function suggestedTripBudgetUsd(input: {
  stops: Array<{ destination?: string; city?: string; country?: string; nights?: number; startDate?: string; endDate?: string }>;
  travelers: number;
  origin?: string | null;
  returnFrom?: { city?: string | null; country?: string | null } | string | null;
  flightsUsd?: number | null;
  tier?: StayTier;
}): number {
  const flights =
    input.flightsUsd != null && input.flightsUsd >= 0
      ? input.flightsUsd
      : heuristicFlightsUsd(input.stops, input.travelers, input.origin, input.returnFrom);
  const stays = staysEstimateUsd(input.stops, input.tier ?? 'mid');
  const daily = dailyCostsUsd(input.stops, input.travelers);
  const total = flights + stays + daily;
  return Math.max(500, Math.round(total / 250) * 250);
}

export type PlanCostBreakdown = {
  flights: number;
  stays: number;
  daily: number;
  total: number;
};

/** True when the saved budget is well above a realistic plan cost. */
export function budgetFarAbovePlan(budget: number | null | undefined, planTotal: number): boolean {
  if (budget == null || !(budget > 0) || !(planTotal > 0)) return false;
  return budget > planTotal * 1.15 && budget - planTotal >= 500;
}

export function budgetLeftoverUsd(
  budget: number | null | undefined,
  planTotal: number
): number | null {
  if (budget == null || !(budget > 0) || !(planTotal > 0)) return null;
  const leftover = Math.round(budget) - Math.round(planTotal);
  return leftover > 0 ? leftover : null;
}

/** Keep a high leftover from becoming the AI's spending target. */
export function planningBudgetUsd(input: {
  budget?: number | null;
  stops: Array<{ destination?: string; city?: string; country?: string; nights?: number; startDate?: string; endDate?: string }>;
  travelers: number;
  origin?: string | null;
}): number | undefined {
  const budget = input.budget != null && input.budget > 0 ? Math.round(input.budget) : undefined;
  if (!budget) return undefined;
  if (!input.stops.length) return budget;
  const suggested = suggestedTripBudgetUsd({
    stops: input.stops,
    travelers: input.travelers,
    origin: input.origin,
  });
  return budgetFarAbovePlan(budget, suggested) ? suggested : budget;
}

export function planCostBreakdown(input: {
  stops: TripStop[];
  travelers: number;
  flightsUsd?: number | null;
  stayTier?: StayTier;
  origin?: string | null;
  returnFrom?: { city?: string | null; country?: string | null } | string | null;
}): PlanCostBreakdown {
  const flights =
    input.flightsUsd != null && input.flightsUsd >= 0
      ? Math.round(input.flightsUsd)
      : heuristicFlightsUsd(input.stops, input.travelers, input.origin, input.returnFrom);
  const stays = staysEstimateUsd(input.stops, input.stayTier ?? 'mid');
  const daily = dailyCostsUsd(input.stops, input.travelers);
  return { flights, stays, daily, total: flights + stays + daily };
}

export type BudgetFitState = {
  budget: number;
  planTotal: number;
  overBy: number;
  raiseTo: number;
  shortenToNights: number | null;
  budgetNightly: number;
  stayTier: StayTier;
  flightsLengthNote: string | null;
  breakdown: PlanCostBreakdown;
};

function money(amount: number): string {
  return `$${Math.round(amount).toLocaleString('en-US')}`;
}

export function budgetFitState(input: {
  budget: number | null | undefined;
  stops: TripStop[];
  travelers: number;
  flightsUsd?: number | null;
  stayTier?: StayTier;
  origin?: string | null;
  returnFrom?: { city?: string | null; country?: string | null } | string | null;
}): BudgetFitState | null {
  if (input.budget == null || input.budget <= 0) return null;
  const breakdown = planCostBreakdown(input);
  if (breakdown.total <= input.budget) return null;
  const nights = nightsOnStops(input.stops);
  const budgetNightly = Math.round(
    hotelBandMid(hotelBandForPlace(stopLabel(input.stops[0] ?? {}), 'budget'))
  );
  const raiseTo = Math.ceil(breakdown.total / 50) * 50;
  const fitNights = nightsThatFit(input);
  const shortenTooSevere = fitNights != null && nights > 0 && fitNights < nights * 0.5;
  return {
    budget: Math.round(input.budget),
    planTotal: breakdown.total,
    overBy: breakdown.total - Math.round(input.budget),
    raiseTo,
    shortenToNights: shortenTooSevere ? null : fitNights,
    budgetNightly,
    stayTier: input.stayTier ?? 'mid',
    flightsLengthNote: shortenTooSevere
      ? `Flights alone are about ${money(breakdown.flights)}, so this length needs about ${money(raiseTo)}.`
      : null,
    breakdown,
  };
}

export function budgetFitHeadline(state: BudgetFitState): string {
  return `This plan is about ${money(state.overBy)} over your ${money(state.budget)} budget.`;
}

function scaledStops(stops: TripStop[], targetNights: number): TripStop[] {
  const current = nightsOnStops(stops);
  if (current <= 0 || targetNights >= current) return stops;
  const minEach = stops.map((stop) => (deriveNightsFromStop(stop) > 0 ? 1 : 0));
  const minTotal = minEach.reduce((sum, n) => sum + n, 0);
  const target = Math.max(minTotal, Math.round(targetNights));
  const raw = stops.map((stop, i) => {
    const nights = deriveNightsFromStop(stop);
    if (nights <= 0) return 0;
    return Math.max(1, Math.round((nights / current) * target));
  });
  let sum = raw.reduce((total, n) => total + n, 0);
  let guard = 0;
  while (sum > target && guard < 40) {
    const idx = raw.reduce((best, n, i) => (n > raw[best] ? i : best), 0);
    if (raw[idx] <= 1) break;
    raw[idx] -= 1;
    sum -= 1;
    guard += 1;
  }
  while (sum < target && guard < 80) {
    const idx = raw.reduce((best, n, i) => (n > raw[best] ? i : best), 0);
    raw[idx] += 1;
    sum += 1;
    guard += 1;
  }
  return stops.map((stop, i) => ({ ...stop, nights: raw[i] }));
}

export function shortenStopsToNights(stops: TripStop[], targetNights: number): TripStop[] {
  const scaled = scaledStops(stops, targetNights);
  const start = stops[0]?.startDate;
  if (!start) return scaled;
  let cursor = start;
  return scaled.map((stop, i) => {
    const nights = Math.max(0, Math.round(stop.nights ?? 0));
    const startDate = cursor;
    const end = new Date(`${cursor}T12:00:00.000Z`);
    end.setUTCDate(end.getUTCDate() + nights);
    const endDate = end.toISOString().slice(0, 10);
    cursor = endDate;
    return { ...stop, startDate, endDate, nights, order: i };
  });
}

function nightsThatFit(input: {
  budget: number | null | undefined;
  stops: TripStop[];
  travelers: number;
  flightsUsd?: number | null;
  stayTier?: StayTier;
  origin?: string | null;
  returnFrom?: { city?: string | null; country?: string | null } | string | null;
}): number | null {
  if (input.budget == null || input.budget <= 0) return null;
  const current = nightsOnStops(input.stops);
  const minNights = input.stops.filter((stop) => deriveNightsFromStop(stop) > 0).length;
  if (current <= minNights) return null;
  for (let nights = current - 1; nights >= minNights; nights -= 1) {
    const shortened = shortenStopsToNights(input.stops, nights);
    const cost = planCostBreakdown({ ...input, stops: shortened });
    if (cost.total <= input.budget) return nights;
  }
  return minNights < current ? minNights : null;
}

function overlayBand(preview: TripPreview | StopPreview, label: string, tier: StayTier): HotelBand {
  const band = hotelBandForPlace(label, tier);
  return {
    ...band,
    style: TIER_STYLE[tier],
    area: preview.hotelBand?.area && tier === 'mid' ? preview.hotelBand.area : band.area,
  };
}

/** Replace stored hotel ranges with the destination tier for this trip. */
export function applyStayTierToSuggestions(
  suggestions: unknown,
  stops: Array<{ destination?: string; city?: string; country?: string }>,
  tier: StayTier
): unknown {
  const parsed = parseStoredSuggestions(suggestions);
  const rawPreviews =
    suggestions && typeof suggestions === 'object'
      ? (suggestions as { stopPreviews?: unknown }).stopPreviews
      : undefined;
  const previewList: StopPreview[] = parsed.isMultiStop
    ? parsed.stopPreviews
    : Array.isArray(rawPreviews)
      ? rawPreviews
          .map((sp) =>
            sp && typeof sp === 'object'
              ? ({
                  destination: String((sp as { destination?: string }).destination ?? ''),
                  ...(sp as object),
                } as StopPreview)
              : { destination: '' }
          )
          .filter((sp) => sp.destination)
      : [];
  const hasStopPreviews = parsed.isMultiStop || previewList.length > 0;
  if (hasStopPreviews && suggestions && typeof suggestions === 'object') {
    parsed.stopPreviews = previewList;
    const blob = suggestions as StoredSuggestions & { stopPreviews?: StopPreview[] };
    const stopPreviews = (parsed.stopPreviews.length ? parsed.stopPreviews : stops.map((stop) => ({
      destination: stop.destination || stop.city || '',
    }))).map((preview, index) => {
      const stop = stops[index];
      const label = stop ? stopLabel(stop) : preview.destination;
      return { ...preview, hotelBand: overlayBand(preview, label, tier) };
    });
    const first = stops[0] ? stopLabel(stops[0]) : parsed.overview.destinationCountry || '';
    return {
      ...(typeof blob === 'object' ? blob : {}),
      multiStop: true,
      overview: { ...parsed.overview, hotelBand: overlayBand(parsed.overview, first, tier) },
      stopPreviews,
    };
  }
  const label = stops[0] ? stopLabel(stops[0]) : '';
  const overview = parsed.overview;
  if (suggestions && typeof suggestions === 'object') {
    return { ...(suggestions as object), ...overview, hotelBand: overlayBand(overview, label, tier) };
  }
  return { ...overview, hotelBand: overlayBand(overview, label, tier) };
}

export function mergeStayTierPreference(
  preferences: unknown,
  tier: StayTier
): Record<string, unknown> {
  const base =
    preferences && typeof preferences === 'object' && !Array.isArray(preferences)
      ? { ...(preferences as Record<string, unknown>) }
      : {};
  base.stayTier = tier;
  return base;
}
