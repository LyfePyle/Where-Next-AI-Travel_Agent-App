/**
 * src/lib/trip-preview.ts
 * Normalizes the AI-generated "preview" content for a trip (description, why-it-fits,
 * highlights, cost bands, crowd/weather/seasonality) into a stable shape.
 *
 * This content used to travel only through URL query params, so a saved trip lost it
 * the moment its details page was reopened by ID. We now persist this blob in the
 * trips.suggestions jsonb column and rehydrate from it, so saved trips render fully
 * regardless of how they're opened.
 *
 * Multi-stop trips use `{ multiStop: true, overview, stopPreviews[] }` so each city
 * keeps its own AI content when reopened from Saved Trips (not just URL params).
 */

import {
  isStayLocalTripType,
  normalizeGroundTravel,
  parseLocalRange,
  type GroundTravel,
  type LocalRange,
} from '@/lib/stay-local';
import { englishCountryName, foldCountryKey } from '@/lib/english-country';

export interface TripPreview {
  description?: string;
  whyItFits?: string;
  highlights?: string[];
  fitScore?: number;
  crowdLevel?: 'Low' | 'Medium' | 'High';
  seasonality?: string;
  weatherTemp?: number;
  weatherIcon?: string;
  flightBand?: { min: number; max: number };
  /** party = flightBand is already the total for every traveller. */
  flightBandScope?: 'party' | 'person';
  hotelBand?: { min: number; max: number; style?: string; area?: string };
  from?: string;
  tripType?: 'stay-local';
  localRange?: LocalRange;
  originCountry?: string;
  destinationCountry?: string;
  groundTravel?: GroundTravel;
  exploreStyle?: ExploreStyle;
}

export type ExploreStyle = 'city_walk' | 'town_stroll' | 'day_outing' | 'none';

export interface StopPreview extends TripPreview {
  destination: string;
  /** How to explore this city. Missing means the card has not decided yet. */
  exploreStyle?: ExploreStyle;
}

export interface MultiStopSuggestionsBlob {
  multiStop: true;
  overview: TripPreview;
  stopPreviews: StopPreview[];
}

export type StoredSuggestions = TripPreview | MultiStopSuggestionsBlob;

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}

function num(v: unknown): number | undefined {
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * Build a normalized TripPreview from a loose source object. Accepts common field
 * aliases so it works with both a raw AI `suggestion` object and the flatter payloads
 * the save endpoints receive (e.g. `reason` for whyItFits, `bestTime` for seasonality).
 */
export function buildTripPreview(src: Record<string, unknown> | null | undefined): TripPreview {
  if (!src || typeof src !== 'object') return {};
  const p: TripPreview = {};

  const description = str(src.description);
  if (description) p.description = description;

  const whyItFits = str(src.whyItFits) ?? str(src.reason);
  if (whyItFits) p.whyItFits = whyItFits;

  const rawHighlights = src.highlights;
  if (Array.isArray(rawHighlights)) {
    const cleaned = rawHighlights
      .map((h) => (typeof h === 'string' ? h.trim() : ''))
      .filter(Boolean);
    if (cleaned.length) p.highlights = cleaned;
  } else if (typeof rawHighlights === 'string' && rawHighlights.trim()) {
    const cleaned = rawHighlights
      .split(',')
      .map((h) => h.trim())
      .filter(Boolean);
    if (cleaned.length) p.highlights = cleaned;
  }

  const fitScore = num(src.fitScore);
  if (fitScore != null && fitScore > 0) p.fitScore = fitScore;

  const crowd = str(src.crowdLevel);
  if (crowd === 'Low' || crowd === 'Medium' || crowd === 'High') p.crowdLevel = crowd;

  const seasonality = str(src.seasonality) ?? str(src.bestTime);
  if (seasonality) p.seasonality = seasonality;

  const weather = (src.weather as Record<string, unknown> | undefined) ?? undefined;
  const weatherTemp = num(src.weatherTemp) ?? num(weather?.temp);
  if (weatherTemp != null) p.weatherTemp = weatherTemp;
  const weatherIcon = str(src.weatherIcon) ?? str(weather?.icon);
  if (weatherIcon) p.weatherIcon = weatherIcon;

  const stayLocal = isStayLocalTripType(str(src.tripType));
  if (!stayLocal) {
    const flightBand = src.flightBand as Record<string, unknown> | undefined;
    const fbMin = num(flightBand?.min) ?? num(src.flightMin);
    const fbMax = num(flightBand?.max) ?? num(src.flightMax);
    if (fbMin != null && fbMax != null) p.flightBand = { min: fbMin, max: fbMax };
    const scope = str(src.flightBandScope) ?? str(flightBand?.scope);
    if (scope === 'party' || scope === 'person') p.flightBandScope = scope;
  }

  const hotelBand = src.hotelBand as Record<string, unknown> | undefined;
  const hbMin = num(hotelBand?.min) ?? num(src.hotelMin);
  const hbMax = num(hotelBand?.max) ?? num(src.hotelMax);
  if (hbMin != null && hbMax != null) {
    p.hotelBand = {
      min: hbMin,
      max: hbMax,
      style: str(hotelBand?.style) ?? str(src.hotelStyle),
      area: str(hotelBand?.area) ?? str(src.hotelArea),
    };
  }

  const from = str(src.from);
  if (from) p.from = from;

  const exploreStyle = str(src.exploreStyle) ?? str(src.explore_style);
  if (
    exploreStyle === 'city_walk' ||
    exploreStyle === 'town_stroll' ||
    exploreStyle === 'day_outing' ||
    exploreStyle === 'none'
  ) {
    p.exploreStyle = exploreStyle;
  }

  if (stayLocal) {
    p.tripType = 'stay-local';
    const range = parseLocalRange(str(src.localRange));
    if (range) {
      p.localRange = range;
      p.groundTravel = normalizeGroundTravel(src.groundTravel, range);
    }
    const originCountry = str(src.originCountry);
    if (originCountry) p.originCountry = originCountry;
    const destinationCountry = str(src.destinationCountry) ?? str(src.country);
    if (destinationCountry) p.destinationCountry = destinationCountry;
  }

  return p;
}

export function buildStopPreview(src: Record<string, unknown>): StopPreview {
  const destination = str(src.destination) ?? '';
  return { destination, ...buildTripPreview(src) };
}

export function isMultiStopBlob(raw: unknown): raw is MultiStopSuggestionsBlob {
  return (
    typeof raw === 'object' &&
    raw !== null &&
    (raw as MultiStopSuggestionsBlob).multiStop === true &&
    Array.isArray((raw as MultiStopSuggestionsBlob).stopPreviews)
  );
}

/** Parse a stored suggestions blob (single- or multi-stop) for rehydration. */
export function parseStoredSuggestions(raw: unknown): {
  overview: TripPreview;
  stopPreviews: StopPreview[];
  isMultiStop: boolean;
} {
  if (isMultiStopBlob(raw)) {
    const overview = buildTripPreview(
      raw.overview && typeof raw.overview === 'object'
        ? (raw.overview as Record<string, unknown>)
        : {}
    );
    const stopPreviews = raw.stopPreviews
      .map((sp) =>
        buildStopPreview(
          sp && typeof sp === 'object' ? (sp as unknown as Record<string, unknown>) : { destination: '' }
        )
      )
      .filter((sp) => sp.destination);
    return { overview, stopPreviews, isMultiStop: true };
  }

  const overview = buildTripPreview(
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null
  );
  return { overview, stopPreviews: [], isMultiStop: false };
}

/** City plus English country, so Slovensko and Slovakia are the same place. */
export function stopPlaceIdentity(stop: {
  city?: string;
  country?: string;
  destination?: string;
}): string {
  const destination = stop.destination?.trim() || '';
  const city = foldCountryKey((stop.city || destination.split(',')[0] || '').trim());
  const rawCountry = (stop.country || destination.split(',').slice(-1)[0] || '').trim();
  return `${city}|${foldCountryKey(englishCountryName(rawCountry))}`;
}

/** True when this preview was written for this stop and still has something to show. */
export function previewSourceFitsStop(
  source: { destination?: string; description?: string; highlights?: string[]; hotelBand?: { min?: number; max?: number } } | null | undefined,
  stop: { city?: string; country?: string; destination: string }
): boolean {
  if (!source?.destination?.trim()) return false;
  if (stopPlaceIdentity({ destination: source.destination }) !== stopPlaceIdentity(stop)) return false;
  return Boolean(source.description?.trim() || source.highlights?.length || source.hotelBand);
}

/** City token for matching "Granada" ↔ "Granada, Nicaragua". */
function cityKeyFromDestination(destination: string): string {
  const d = destination.trim();
  if (!d) return '';
  const city = d.split(',')[0]?.trim();
  return (city || d).toLowerCase();
}

/** Match a stop preview by destination / city name. Never falls back to array index. */
export function getStopPreviewForDestination(
  stopPreviews: StopPreview[],
  destination: string,
  _index?: number
): StopPreview | undefined {
  if (!destination.trim() || stopPreviews.length === 0) return undefined;

  const norm = destination.toLowerCase().trim();
  const stopCity = cityKeyFromDestination(destination);

  const byName = stopPreviews.find((sp) => sp.destination.toLowerCase().trim() === norm);
  if (byName) return byName;

  if (stopCity) {
    const byCity = stopPreviews.find(
      (sp) => cityKeyFromDestination(sp.destination) === stopCity
    );
    if (byCity) return byCity;
  }

  return undefined;
}

/** Neutral per-city preview when AI stopPreviews are missing (no borrowed overview content). */
export function neutralStopPreview(destination: string): StopPreview {
  const cityLabel = destination.split(',')[0]?.trim() || destination.trim() || 'this city';
  return {
    destination: destination.trim() || cityLabel,
    description: `Explore ${cityLabel} on your multi-city itinerary.`,
    highlights: [`Discover ${cityLabel}`],
  };
}

/**
 * Build the suggestions blob for persistence. Multi-stop trips get a structured blob
 * with per-stop previews; single-stop trips stay a flat TripPreview for compatibility.
 */
export function buildMultiStopSuggestionsBlob(
  suggestion: Record<string, unknown> | null | undefined,
  stops: Array<{ destination: string }>,
  extra?: Record<string, unknown>
): StoredSuggestions {
  const overview = buildTripPreview({ ...(suggestion ?? {}), ...(extra ?? {}) });
  const resolvedStops = stops.map((s) => s.destination?.trim()).filter(Boolean);

  if (resolvedStops.length <= 1) {
    return overview;
  }

  const aiStopPreviews = suggestion?.stopPreviews;
  let stopPreviews: StopPreview[];

  if (Array.isArray(aiStopPreviews) && aiStopPreviews.length > 0) {
    stopPreviews = resolvedStops.map((dest, i) => {
      const match =
        aiStopPreviews.find(
          (sp) =>
            typeof sp === 'object' &&
            sp !== null &&
            str((sp as Record<string, unknown>).destination)?.toLowerCase() === dest.toLowerCase()
        ) ?? aiStopPreviews[i];
      return buildStopPreview({
        ...(match && typeof match === 'object' ? (match as Record<string, unknown>) : {}),
        destination: dest,
      });
    });
  } else {
    stopPreviews = resolvedStops.map((dest) => neutralStopPreview(dest));
  }

  return {
    multiStop: true,
    overview,
    stopPreviews,
  };
}

/**
 * Async builder: when AI stopPreviews are missing, generate destination-specific
 * previews per stop instead of cloning trip overview content.
 */
export async function buildMultiStopSuggestionsBlobAsync(
  suggestion: Record<string, unknown> | null | undefined,
  stops: Array<{ destination: string; city?: string; country?: string }>,
  extra?: Record<string, unknown>
): Promise<StoredSuggestions> {
  const resolvedStops = stops.map((s) => s.destination?.trim()).filter(Boolean);
  if (resolvedStops.length <= 1) {
    return buildMultiStopSuggestionsBlob(suggestion, stops, extra);
  }

  const { generateStopPreview } = await import('@/lib/generate-stop-preview');
  const previewContext = {
    vibe: str(extra?.vibe),
    budgetAmount: num(extra?.budgetAmount),
  };

  const previewFor = async (stop: (typeof stops)[number]): Promise<StopPreview> => {
    const dest = stop.destination?.trim();
    if (!dest) return neutralStopPreview('');
    const parts = dest.split(',').map((p) => p.trim()).filter(Boolean);
    const city = stop.city || parts[0] || dest;
    const country = englishCountryName(
      stop.country || (parts.length > 1 ? parts[parts.length - 1] : '')
    );
    if (!country) return neutralStopPreview(dest);
    try {
      return await generateStopPreview(city, country, previewContext);
    } catch {
      return neutralStopPreview(dest);
    }
  };

  const aiStopPreviews = suggestion?.stopPreviews;
  if (Array.isArray(aiStopPreviews) && aiStopPreviews.length > 0) {
    const blob = buildMultiStopSuggestionsBlob(suggestion, stops, extra);
    if (!isMultiStopBlob(blob)) return blob;
    const stopPreviews = await Promise.all(
      stops.map(async (stop, index) => {
        const dest = stop.destination?.trim() || '';
        const matched =
          aiStopPreviews.find(
            (sp) =>
              typeof sp === 'object' &&
              sp !== null &&
              str((sp as Record<string, unknown>).destination)?.toLowerCase() === dest.toLowerCase()
          ) ?? aiStopPreviews[index];
        const record =
          matched && typeof matched === 'object' ? (matched as Record<string, unknown>) : null;
        const highlights = Array.isArray(record?.highlights)
          ? record.highlights.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          : undefined;
        const hotel = record?.hotelBand;
        const source = record
          ? {
              destination: str(record.destination),
              description: str(record.description),
              highlights,
              hotelBand:
                hotel && typeof hotel === 'object'
                  ? (hotel as { min?: number; max?: number })
                  : undefined,
            }
          : null;
        if (dest && previewSourceFitsStop(source, stop)) {
          return blob.stopPreviews[index] ?? neutralStopPreview(dest);
        }
        return previewFor(stop);
      })
    );
    return {
      ...blob,
      stopPreviews: stopPreviews.filter((sp) => sp.destination),
    };
  }

  const overview = buildTripPreview({ ...(suggestion ?? {}), ...(extra ?? {}) });
  const stopPreviews = await Promise.all(stops.map((stop) => previewFor(stop)));

  return {
    multiStop: true,
    overview,
    stopPreviews: stopPreviews.filter((sp) => sp.destination),
  };
}

/** True when the preview carries no usable content (so we can skip storing an empty blob). */
export function isPreviewEmpty(p: TripPreview): boolean {
  return Object.keys(p).length === 0;
}

/** True when a stored blob has no usable content. */
export function isStoredSuggestionsEmpty(blob: StoredSuggestions): boolean {
  if (isMultiStopBlob(blob)) {
    return isPreviewEmpty(blob.overview) && blob.stopPreviews.every((sp) => isPreviewEmpty(sp));
  }
  return isPreviewEmpty(blob);
}

/** Upsert one stop preview into a stored suggestions blob (add/swap in chat). */
export function upsertStopPreviewInSuggestions(
  suggestions: unknown,
  preview: StopPreview,
  removeDestination?: string
): StoredSuggestions {
  const { overview, stopPreviews, isMultiStop } = parseStoredSuggestions(suggestions);
  const removeKey = removeDestination ? cityKeyFromDestination(removeDestination) : '';

  let next = stopPreviews.filter(
    (sp) => !removeKey || cityKeyFromDestination(sp.destination) !== removeKey
  );

  const previewKey = cityKeyFromDestination(preview.destination);
  const existingIdx = next.findIndex(
    (sp) => cityKeyFromDestination(sp.destination) === previewKey
  );
  if (existingIdx >= 0) {
    next = next.map((sp, i) => (i === existingIdx ? preview : sp));
  } else {
    next = [...next, preview];
  }

  if (!isMultiStop && next.length <= 1) {
    return buildTripPreview({ ...overview, ...preview });
  }

  return { multiStop: true, overview, stopPreviews: next };
}

/** Remove preview for a destination (remove_stop in chat). */
export function removeStopPreviewFromSuggestions(
  suggestions: unknown,
  destination: string
): StoredSuggestions {
  const { overview, stopPreviews, isMultiStop } = parseStoredSuggestions(suggestions);
  const key = cityKeyFromDestination(destination);
  const next = stopPreviews.filter((sp) => cityKeyFromDestination(sp.destination) !== key);

  if (!isMultiStop) {
    return overview;
  }

  return { multiStop: true, overview, stopPreviews: next };
}
