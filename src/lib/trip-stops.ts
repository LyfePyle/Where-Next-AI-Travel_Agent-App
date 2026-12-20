/**
 * src/lib/trip-stops.ts
 *
 * Single source of truth for reading and writing trips.stops JSONB.
 * Always normalize on read; legacy single-destination rows synthesize one stop.
 */

import type { TripStop } from '@/types/trip';
import {
  disambiguatedCountry,
  isLikelyCountryName,
  resolveGeocodeCountry,
} from '@/lib/geocode-disambiguation';
import { englishCountryName, englishPlaceLabel } from '@/lib/english-country';
import { applyIslandStopFixes } from '@/lib/island-places';
import { cleanCityName } from '@/lib/place-display-name';

export interface TripRowLike {
  destination?: string | null;
  title?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  stops?: unknown;
}

export interface CountryStopGroup {
  country: string;
  stops: TripStop[];
}

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

function inferCountryFromDestination(destination: string): string | undefined {
  const d = destination.trim();
  if (!d) return undefined;
  if (d.includes('→')) return undefined;
  const parts = d.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    const last = parts[parts.length - 1];
    if (isLikelyCountryName(last)) return last;
    return disambiguatedCountry(parts[0]) ?? disambiguatedCountry(last);
  }
  return disambiguatedCountry(parts[0] ?? d);
}

/** Fill missing or invalid stop.country from disambiguation + sibling stops. */
export function enrichStopCountries(stops: TripStop[]): TripStop[] {
  const apply = (current: TripStop[]): TripStop[] => {
    const siblingCountries = current
      .map((s) => s.country)
      .filter((c): c is string => Boolean(c?.trim()));

    return current.map((stop) => {
      const city = stop.city || stop.destination.split(',')[0]?.trim() || stop.destination;
      const resolved = resolveGeocodeCountry(city, stop.country, siblingCountries);
      if (!resolved || resolved === stop.country) return stop;
      return { ...stop, country: resolved };
    });
  };

  // Second pass lets sibling majority see countries assigned in the first pass
  // (e.g. Liberia → Costa Rica, then Arenal / Monteverde inherit that).
  return apply(apply(stops));
}

/** City + resolved country for geocoding a stop within a trip. */
export function geocodeContextForStop(
  stop: TripStop,
  allStops: TripStop[]
): { city: string; country: string | undefined } {
  const city = stop.city || stop.destination.split(',')[0]?.trim() || stop.destination;
  const siblingCountries = allStops
    .filter((s) => s.id !== stop.id)
    .map((s) => s.country)
    .filter((c): c is string => Boolean(c?.trim()));
  const country = resolveGeocodeCountry(city, stop.country, siblingCountries);
  return { city, country };
}

function inferCityFromDestination(destination: string): string | undefined {
  const d = destination.trim();
  if (!d || d.includes('→')) return undefined;
  const parts = d.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) return parts[0];
  return undefined;
}

/** English city label on a stored destination, including old "Pulau Bali" rows. */
function cleanDestinationLabel(destination: string): string {
  const trimmed = destination.trim();
  if (!trimmed || trimmed.includes('→')) return trimmed;
  const parts = trimmed.split(',').map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0) return trimmed;
  parts[0] = cleanCityName(parts[0]) || parts[0];
  return parts.join(', ');
}

/** Normalize one raw stop object from JSONB or client payload. */
export function normalizeStop(
  raw: unknown,
  index: number,
  fallback?: { startDate?: string; endDate?: string }
): TripStop | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const destinationRaw = englishPlaceLabel(str(o.destination));
  if (!destinationRaw) return null;
  const destination = cleanDestinationLabel(destinationRaw);

  const id = str(o.id) || `stop-${index}`;
  const startDate = str(o.startDate) || fallback?.startDate || '';
  const endDate = str(o.endDate) || fallback?.endDate || '';
  const countryRaw = str(o.country) || inferCountryFromDestination(destination);
  const country = countryRaw ? englishCountryName(countryRaw) : '';
  const cityRaw = str(o.city) || inferCityFromDestination(destination);
  const city = cityRaw ? cleanCityName(cityRaw) : '';
  const order =
    typeof o.order === 'number' && Number.isFinite(o.order) ? o.order : index;
  const notes = str(o.notes) || undefined;
  const nightsRaw = o.nights;
  const nights =
    typeof nightsRaw === 'number' && Number.isFinite(nightsRaw) && nightsRaw >= 0
      ? Math.round(nightsRaw)
      : undefined;

  const label = city && country ? `${city}, ${country}` : destination;
  const stop: TripStop = { id, destination: label, startDate, endDate, order };
  if (country) stop.country = country;
  if (city) stop.city = city;
  if (notes) stop.notes = notes;
  if (nights != null) stop.nights = nights;
  const lat = typeof o.lat === 'number' && Number.isFinite(o.lat) ? o.lat : undefined;
  const lng = typeof o.lng === 'number' && Number.isFinite(o.lng) ? o.lng : undefined;
  if (lat != null && lng != null) {
    stop.lat = lat;
    stop.lng = lng;
  }
  return stop;
}

/** Synthesize a single stop from legacy trip columns. */
export function legacyStopFromRow(row: TripRowLike): TripStop {
  const destination =
    cleanDestinationLabel(englishPlaceLabel(str(row.destination) || str(row.title) || 'Your destination'));
  const startDate = str(row.start_date);
  const endDate = str(row.end_date);
  const country = inferCountryFromDestination(destination);
  const cityRaw = inferCityFromDestination(destination);
  const city = cityRaw ? cleanCityName(cityRaw) : cityRaw;

  const stop: TripStop = {
    id: 'stop-0',
    destination,
    startDate,
    endDate,
    order: 0,
  };
  if (country) stop.country = country;
  if (city) stop.city = city;
  return stop;
}

/**
 * Answer "what are this trip's stops?" for any trips row (or hub-shaped object).
 * Never throws; malformed JSON falls back to legacy single stop.
 */
export function normalizeTripStopsFromRow(row: TripRowLike): TripStop[] {
  const fallbackDates = {
    startDate: str(row.start_date),
    endDate: str(row.end_date),
  };

  let rawStops: unknown = row.stops;
  if (typeof rawStops === 'string') {
    try {
      rawStops = JSON.parse(rawStops);
    } catch {
      rawStops = null;
    }
  }

  if (Array.isArray(rawStops) && rawStops.length > 0) {
    const normalized = rawStops
      .map((s, i) => normalizeStop(s, i, fallbackDates))
      .filter((s): s is TripStop => s !== null);
    if (normalized.length > 0) {
      return applyIslandStopFixes(
        enrichStopCountries(
          normalized
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
            .map((s, i) => ({ ...s, order: s.order ?? i }))
        )
      );
    }
  }

  return applyIslandStopFixes(enrichStopCountries([legacyStopFromRow(row)]));
}

/** Prepare stops for trips.stops JSONB on insert/update. Returns null when empty. */
export function serializeStopsForDb(stops: TripStop[]): TripStop[] | null {
  if (!Array.isArray(stops) || stops.length === 0) return null;
  const normalized = stops
    .map((s, i) => normalizeStop(s, i))
    .filter((s): s is TripStop => s !== null);
  if (normalized.length === 0) return null;
  const fixed = applyIslandStopFixes(normalized.map((s, i) => ({ ...s, order: s.order ?? i })));
  return fixed.length > 0 ? fixed : null;
}

/** Stable key for duplicate detection: ordered city|country pairs. */
export function stopSetFingerprint(stops: TripStop[]): string {
  const normalized = serializeStopsForDb(stops);
  if (!normalized?.length) return '';
  return normalized
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((s) => {
      const city = (s.city || s.destination.split(',')[0]).trim().toLowerCase();
      const country = (s.country || '').trim().toLowerCase();
      return `${city}|${country}`;
    })
    .join(';;');
}

/** Fingerprint from raw trips.stops JSONB (for server-side duplicate checks). */
export function fingerprintFromStopsJson(raw: unknown): string {
  if (!Array.isArray(raw) || raw.length === 0) return '';
  const stops = raw
    .map((s, i) => normalizeStop(s, i))
    .filter((s): s is TripStop => s !== null);
  return stopSetFingerprint(stops);
}

/** Group normalized stops by country for Stage 2 drill-down UI. */
export function groupStopsByCountry(stops: TripStop[]): CountryStopGroup[] {
  const groups = new Map<string, TripStop[]>();
  for (const stop of stops) {
    const key = stop.country?.trim() || 'Other';
    const list = groups.get(key) ?? [];
    list.push(stop);
    groups.set(key, list);
  }
  return Array.from(groups.entries()).map(([country, countryStops]) => ({
    country,
    stops: countryStops.sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
  }));
}

const DATE_ONLY = /^(\d{4}-\d{2}-\d{2})$/;

/**
 * Date-only strings parse as UTC midnight, which is the previous evening
 * west of UTC. Anchor them at local noon so the calendar day stays put.
 */
export function parseTripDate(value: string): Date {
  const trimmed = value.trim();
  const match = DATE_ONLY.exec(trimmed);
  if (match) return new Date(`${match[1]}T12:00:00`);
  return new Date(trimmed);
}

export function formatTripDate(
  value: string,
  opts: Intl.DateTimeFormatOptions,
  locale = 'en-GB',
): string {
  const date = parseTripDate(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(locale, opts);
}

/** Whole calendar days from local noon today until a stored trip date. */
export function daysUntilTrip(value: string, now = new Date()): number {
  const target = parseTripDate(value);
  const today = new Date(now);
  today.setHours(12, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

export function isoAddDays(iso: string, days: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  d.setDate(d.getDate() + days);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().split('T')[0];
}

/** Nights between dates (shared boundary: same-day checkout/check-in = 0 gap). */
export function nightsBetween(start: string, end: string): number {
  const s = new Date(`${start}T12:00:00`);
  const e = new Date(`${end}T12:00:00`);
  if (isNaN(s.getTime()) || isNaN(e.getTime())) return 0;
  return Math.max(0, Math.round((e.getTime() - s.getTime()) / 86_400_000));
}

const DEFAULT_STOP_NIGHTS = 3;

/**
 * Nights we actually know — from stored nights or real dates.
 * Returns null when length was never set (do not invent a default here).
 */
export function knownNightsFromStop(stop: TripStop): number | null {
  if (typeof stop.nights === 'number' && Number.isFinite(stop.nights) && stop.nights >= 0) {
    return Math.round(stop.nights);
  }
  if (stop.startDate && stop.endDate) {
    const n = nightsBetween(stop.startDate, stop.endDate);
    return n > 0 ? n : null;
  }
  return null;
}

/** Sum of known nights, or null if any stop is still dateless/length-less. */
export function tripKnownNights(stops: TripStop[]): number | null {
  if (!stops.length) return null;
  let total = 0;
  for (const stop of stops) {
    const n = knownNightsFromStop(stop);
    if (n == null) return null;
    total += n;
  }
  return total;
}

/**
 * Fill missing city/country from an AI suggestion. Display `destination` (often
 * an evocative title like "Swiss Alps Nature Retreat") stays unchanged.
 */
export function attachSuggestionPlaceToStops(
  stops: TripStop[],
  suggestion?: { city?: string; country?: string } | null
): TripStop[] {
  if (!stops.length || !suggestion) return stops;
  const city = suggestion.city?.trim() || '';
  const country = suggestion.country?.trim() || '';
  if (!city && !country) return stops;

  if (stops.length === 1) {
    const stop = stops[0];
    return [
      {
        ...stop,
        city: stop.city?.trim() || city || undefined,
        country: stop.country?.trim() || country || undefined,
      },
    ];
  }

  return stops.map((stop) => ({
    ...stop,
    country: stop.country?.trim() || country || undefined,
  }));
}

export function suggestionPlaceFields(suggestion: unknown): {
  city?: string;
  country?: string;
} {
  if (!suggestion || typeof suggestion !== 'object') return {};
  const o = suggestion as Record<string, unknown>;
  const city = typeof o.city === 'string' ? o.city.trim() : '';
  const country = typeof o.country === 'string' ? o.country.trim() : '';
  return {
    ...(city ? { city } : {}),
    ...(country ? { country } : {}),
  };
}

/** Derive nights for one stop from cached nights or stored dates. */
export function deriveNightsFromStop(stop: TripStop): number {
  if (typeof stop.nights === 'number' && Number.isFinite(stop.nights) && stop.nights >= 0) {
    return Math.round(stop.nights);
  }
  if (stop.startDate && stop.endDate) {
    return Math.max(1, nightsBetween(stop.startDate, stop.endDate));
  }
  return DEFAULT_STOP_NIGHTS;
}

/**
 * Cascade arrive/leave dates from trip start + per-stop nights.
 * Stop N+1 arrives on stop N's leave day (shared boundary).
 * Returns null when chain cannot be built (missing start or stops).
 */
export function chainStopsFromNights(
  stops: TripStop[],
  tripStart: string
): TripStop[] | null {
  if (!tripStart || stops.length === 0) return null;

  let cursor = tripStart;
  return stops.map((stop, i) => {
    const n = Math.max(0, deriveNightsFromStop(stop));
    const startDate = cursor;
    const endDate = isoAddDays(cursor, n);
    cursor = endDate;
    return { ...stop, startDate, endDate, nights: n, order: i };
  });
}

/** Re-chain after load so legacy rows with nights metadata get consistent dates. */
export function hydrateStopsWithNights(
  stops: TripStop[],
  tripStart: string
): TripStop[] {
  const withNights = stops.map((s) => ({ ...s, nights: deriveNightsFromStop(s) }));
  return chainStopsFromNights(withNights, tripStart) ?? withNights;
}

/**
 * Split a trip date range evenly across ordered stops.
 * Shared boundary days: stop N ends on the same day stop N+1 starts (checkout/check-in).
 * Remainder nights go on the first stops (a starting point the user can edit).
 */
export function assignDatesAcrossStops(
  stops: TripStop[],
  tripStart: string,
  tripEnd: string
): TripStop[] {
  if (stops.length === 0) return [];
  if (stops.length === 1) {
    const nights =
      tripStart && tripEnd ? nightsBetween(tripStart, tripEnd) : undefined;
    return [
      {
        ...stops[0],
        startDate: tripStart || stops[0].startDate,
        endDate: tripEnd || stops[0].endDate,
        ...(nights != null ? { nights } : {}),
        order: 0,
      },
    ];
  }
  if (!tripStart || !tripEnd) {
    return stops.map((s, i) => ({ ...s, order: i }));
  }

  const totalNights = Math.max(1, nightsBetween(tripStart, tripEnd));
  const n = stops.length;
  const base = Math.floor(totalNights / n);
  const remainder = totalNights % n;

  let cursor = tripStart;
  return stops.map((stop, i) => {
    const nights = base + (i < remainder ? 1 : 0);
    const startDate = cursor;
    const endDate = isoAddDays(cursor, nights);
    cursor = endDate;
    return { ...stop, startDate, endDate, nights, order: i };
  });
}

export interface StopsValidationResult {
  ok: boolean;
  errors: Record<string, string>;
  warnings: string[];
}

/**
 * Older trips can have stop nights that do not add up to the dates.
 * Put the difference on the last stop and rebuild the dates.
 * If that would make the last stop negative, the caller shows the error.
 */
export function repairStopNightsForSave(stops: TripStop[]): {
  stops: TripStop[];
  error: string | null;
} {
  const serialized = serializeStopsForDb(stops);
  if (!serialized?.length) return { stops, error: 'Could not validate stops.' };
  const first = serialized[0];
  const last = serialized[serialized.length - 1];
  if (!first?.startDate || !last?.endDate) return { stops: serialized, error: null };

  const tripNights = nightsBetween(first.startDate, last.endDate);
  const nightsList = serialized.map((stop) =>
    typeof stop.nights === 'number' ? stop.nights : nightsBetween(stop.startDate, stop.endDate)
  );
  const stopNights = nightsList.reduce((sum, nights) => sum + nights, 0);
  if (tripNights > 0 && stopNights !== tripNights) {
    const nextLast = nightsList[nightsList.length - 1] + (tripNights - stopNights);
    if (nextLast < 0) {
      return {
        stops: serialized,
        error: `Stop nights add up to ${stopNights}, and the trip is ${tripNights} nights. Change the last stop so the nights match.`,
      };
    }
    nightsList[nightsList.length - 1] = nextLast;
  }

  const chained = chainStopsFromNights(
    serialized.map((stop, index) => ({ ...stop, nights: nightsList[index] })),
    first.startDate
  );
  return { stops: chained ?? serialized, error: null };
}

function stopNightsValue(stop: TripStop): number {
  if (typeof stop.nights === 'number' && Number.isFinite(stop.nights)) return stop.nights;
  return nightsBetween(stop.startDate, stop.endDate);
}

/**
 * One-time Overview copy after save repairs nights so they match the dates.
 * Names the stop whose nights changed.
 */
export function nightsAdjustedNote(before: TripStop[], after: TripStop[]): string | null {
  if (!before.length || !after.length) return null;
  const start = before[0]?.startDate;
  const end = before[before.length - 1]?.endDate;
  if (!start || !end) return null;
  const tripNights = nightsBetween(start, end);
  const beforeNights = before.map(stopNightsValue);
  const sum = beforeNights.reduce((total, nights) => total + nights, 0);
  if (tripNights <= 0 || sum === tripNights) return null;

  const count = Math.min(before.length, after.length);
  for (let i = count - 1; i >= 0; i -= 1) {
    const from = beforeNights[i];
    const to = stopNightsValue(after[i]);
    if (from === to) continue;
    const city = (after[i].city || after[i].destination.split(',')[0] || 'this stop').trim();
    const nightWord = to === 1 ? 'night' : 'nights';
    return `We adjusted ${city} from ${from} to ${to} ${nightWord} so your stops match your dates.`;
  }
  return null;
}

/** Repair nights, then check the stops. Save paths use this so an old mismatch does not block. */
export function prepareStopsForSave(stops: TripStop[]): StopsValidationResult & { stops: TripStop[] | null } {
  const repaired = repairStopNightsForSave(stops);
  if (repaired.error) {
    return { ok: false, errors: { _form: repaired.error }, warnings: [], stops: repaired.stops };
  }
  const validation = validateStopsForSave(repaired.stops);
  return { ...validation, stops: repaired.stops };
}

/** Client/server validation before persisting edited stops. */
export function validateStopsForSave(stops: TripStop[]): StopsValidationResult {
  const errors: Record<string, string> = {};
  const warnings: string[] = [];

  if (!Array.isArray(stops) || stops.length === 0) {
    return { ok: false, errors: { _form: 'At least one stop is required.' }, warnings };
  }

  for (let i = 0; i < stops.length; i++) {
    const stop = stops[i];
    const dest = str(stop.destination);
    if (!dest) {
      errors[stop.id] = 'Enter a destination (e.g. Monteverde, Costa Rica).';
      continue;
    }
    if (!stop.startDate && !stop.endDate) {
      continue;
    }
    if (!stop.startDate || !stop.endDate) {
      errors[stop.id] = 'Start and end dates are required.';
      continue;
    }
    if (stop.startDate > stop.endDate) {
      errors[stop.id] = 'End date must be on or after start date.';
    }
    if (typeof stop.nights === 'number' && stop.startDate && stop.endDate) {
      const span = nightsBetween(stop.startDate, stop.endDate);
      if (span !== stop.nights) {
        errors[stop.id] = 'Nights must match the dates on this stop.';
      }
    }
    if (i > 0) {
      const prev = stops[i - 1];
      if (prev.endDate && stop.startDate && stop.startDate < prev.endDate) {
        warnings.push(
          `${stop.destination || `Stop ${i + 1}`} starts before the previous stop ends — check your dates.`
        );
      } else if (prev.endDate && stop.startDate && stop.startDate > prev.endDate) {
        warnings.push(
          `There is a gap between stop ${i} and stop ${i + 1} — check your dates.`
        );
      }
    }
  }

  const serialized = serializeStopsForDb(stops);
  if (!serialized) {
    return { ok: false, errors: { _form: 'Could not validate stops.' }, warnings };
  }

  for (let i = 1; i < serialized.length; i += 1) {
    const prev = (serialized[i - 1].city || serialized[i - 1].destination).split(',')[0].trim().toLowerCase();
    const here = (serialized[i].city || serialized[i].destination).split(',')[0].trim().toLowerCase();
    if (prev && prev === here) {
      errors._form = `${serialized[i].city || 'That city'} is already the stop before this one.`;
    }
  }

  const first = serialized[0];
  const last = serialized[serialized.length - 1];
  if (first?.startDate && last?.endDate) {
    const tripNights = nightsBetween(first.startDate, last.endDate);
    const stopNights = serialized.reduce((sum, stop) => sum + (typeof stop.nights === 'number' ? stop.nights : 0), 0);
    if (tripNights > 0 && stopNights !== tripNights) {
      errors._form = `Stop nights add up to ${stopNights}, and the trip is ${tripNights} nights.`;
    }
  }

  return { ok: Object.keys(errors).length === 0, errors, warnings };
}

/** Auto-title from distinct countries in stop order, e.g. "Costa Rica & Nicaragua". */
export function titleFromCountries(stops: TripStop[]): string {
  const seen = new Set<string>();
  const countries: string[] = [];
  for (const s of stops) {
    const c = s.country?.trim();
    if (c && !seen.has(c.toLowerCase())) {
      seen.add(c.toLowerCase());
      countries.push(c);
    }
  }
  if (countries.length === 0) {
    const first = stops[0]?.destination.split(',')[0]?.trim();
    return first || 'Your trip';
  }
  return countries.join(' & ');
}
