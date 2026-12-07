/**
 * Stay-local trips: one stop, ground travel only.
 * In town is the home city. Day trips are about 2 hours away.
 * Weekend away is about 5 hours by car, ferry, or train.
 */

import { aiDateLine } from '@/lib/date-range';

export const STAY_LOCAL_TRIP_TYPE = 'stay-local' as const;

export type LocalRange = 'in-town' | 'day' | 'weekend';
export type GroundMode = 'drive' | 'ferry' | 'transit' | 'train';

export interface GroundTravel {
  mode: GroundMode;
  /** Rough one-way minutes. */
  minutes: number;
  label: string;
}

const RANGES: LocalRange[] = ['in-town', 'day', 'weekend'];
const MODES: GroundMode[] = ['drive', 'ferry', 'transit', 'train'];

const MODE_LABEL: Record<GroundMode, string> = {
  drive: 'Drive',
  ferry: 'Ferry',
  transit: 'Transit',
  train: 'Train',
};

const CANADA = new Set([
  'canada',
  'british columbia',
  'bc',
  'alberta',
  'ontario',
  'quebec',
  'manitoba',
  'saskatchewan',
  'nova scotia',
  'new brunswick',
  'prince edward island',
  'newfoundland',
  'newfoundland and labrador',
  'yukon',
  'northwest territories',
  'nunavut',
]);

const UNITED_STATES = new Set([
  'united states',
  'united states of america',
  'usa',
  'us',
  'u.s.',
  'u.s.a.',
  'washington',
  'oregon',
  'california',
  'idaho',
  'alaska',
  'montana',
]);

const FLIGHT_WORD = /\b(airports?|airfares?|flights?|flying)\b/i;

export function parseLocalRange(raw: string | null | undefined): LocalRange | undefined {
  const value = raw?.trim().toLowerCase();
  if (value === 'intown' || value === 'in town') return 'in-town';
  if (value && RANGES.includes(value as LocalRange)) return value as LocalRange;
  return undefined;
}

export function isStayLocalTripType(value: string | null | undefined): boolean {
  return value?.trim().toLowerCase() === STAY_LOCAL_TRIP_TYPE;
}

/** Day trips and weekends should not suggest the home city itself. */
export function isHomePlace(place: string | null | undefined, home: string | null | undefined): boolean {
  const origin = (home ?? '').split(',')[0]?.trim().toLowerCase() ?? '';
  const city = (place ?? '').split(',')[0]?.trim().toLowerCase() ?? '';
  if (!origin || !city) return false;
  return city === origin || origin.startsWith(city) || city.startsWith(origin);
}

export function localRangeLabel(range: LocalRange): string {
  if (range === 'in-town') return 'In town';
  if (range === 'day') return 'Day trips · about 2 hours';
  return 'Weekend away · about 5 hours';
}

function canonPlace(raw: string): string {
  return raw.trim().toLowerCase().replace(/\./g, '');
}

/** Country key used to decide whether a weekend crosses a border. */
export function countryKey(raw: string | null | undefined): string {
  const value = canonPlace(raw ?? '');
  if (!value) return '';
  if (CANADA.has(value)) return 'canada';
  if (UNITED_STATES.has(value)) return 'united states';
  if (value === 'uk' || value === 'united kingdom' || value === 'great britain' || value === 'england') {
    return 'united kingdom';
  }
  return value;
}

/** True only when both places are known and they are different countries. */
export function countriesDiffer(
  originCountry: string | null | undefined,
  destinationCountry: string | null | undefined
): boolean {
  const origin = countryKey(originCountry);
  const destination = countryKey(destinationCountry);
  if (!origin || !destination) return false;
  return origin !== destination;
}

export function formatTravelTime(minutes: number): string {
  const rounded = Math.max(1, Math.round(minutes));
  const hours = Math.floor(rounded / 60);
  const mins = rounded % 60;
  if (hours === 0) return `about ${mins} min`;
  if (mins === 0) return `about ${hours}h`;
  return `about ${hours}h ${mins}m`;
}

export function formatGroundTravel(travel: GroundTravel): string {
  return `${travel.label} · ${formatTravelTime(travel.minutes)}`;
}

export function mentionsFlight(text: string | null | undefined): boolean {
  return FLIGHT_WORD.test(text ?? '');
}

/** Drop sentences that mention flights. Used on stay-local copy only. */
export function scrubFlightMentions(text: string, fallback: string): string {
  const trimmed = text.trim();
  if (!trimmed) return fallback;
  const kept = trimmed
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence && !mentionsFlight(sentence));
  return kept.join(' ').trim() || fallback;
}

export function normalizeGroundTravel(
  raw: unknown,
  range: LocalRange
): GroundTravel {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const modeRaw = typeof source.mode === 'string' ? source.mode.trim().toLowerCase() : '';
  const mode: GroundMode = MODES.includes(modeRaw as GroundMode)
    ? (modeRaw as GroundMode)
    : range === 'in-town'
      ? 'transit'
      : 'drive';
  const parsed = Number(source.minutes);
  const fallback = range === 'in-town' ? 30 : range === 'day' ? 90 : 240;
  const cap = range === 'in-town' ? 75 : range === 'day' ? 150 : 360;
  const minutes = Math.min(
    cap,
    Math.max(10, Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : fallback)
  );
  return { mode, minutes, label: MODE_LABEL[mode] };
}

export function stayLocalChecklist(
  range: LocalRange,
  originCountry?: string | null,
  destinationCountry?: string | null
): string[] {
  if (range === 'in-town') {
    return [
      'Book a hotel if you want a staycation',
      'Download offline maps',
      'Add confirmations to Documents tab',
    ];
  }
  const items = [
    'Book accommodation',
    'Notify bank of travel dates',
    'Download offline maps',
    'Add confirmations to Documents tab',
  ];
  if (range === 'weekend' && countriesDiffer(originCountry, destinationCountry)) {
    items.splice(
      1,
      0,
      'Check passport expiry (6 months from travel)',
      'Check visa requirements'
    );
  }
  return items;
}

export function stayLocalBookTypes(
  range: LocalRange
): Array<'hotels' | 'tours' | 'experiences' | 'cars' | 'insurance'> {
  if (range === 'in-town') return ['tours', 'experiences', 'hotels'];
  return ['hotels', 'tours', 'experiences', 'cars', 'insurance'];
}

const IN_TOWN_DESCRIPTION = 'A few days in your own city, with neighbourhoods, food, and a walk.';

export function normalizeStayLocalSuggestion(
  raw: Record<string, unknown>,
  range: LocalRange,
  from: string
): Record<string, unknown> {
  const home = from.trim() || 'your city';
  const city =
    (typeof raw.city === 'string' && raw.city.trim()) ||
    (range === 'in-town' ? home : '');
  const destination =
    (typeof raw.destination === 'string' && raw.destination.trim()) || city || home;
  const description = scrubFlightMentions(
    typeof raw.description === 'string' ? raw.description : '',
    range === 'in-town' ? IN_TOWN_DESCRIPTION : `A ground trip to ${destination}.`
  );
  const whyItFits = scrubFlightMentions(
    typeof raw.whyItFits === 'string' ? raw.whyItFits : '',
    'Easy to reach from home.'
  );
  const highlights = Array.isArray(raw.highlights)
    ? raw.highlights
        .filter((item): item is string => typeof item === 'string')
        .map((item) => scrubFlightMentions(item, ''))
        .filter(Boolean)
        .slice(0, 4)
    : [];
  const teaser = Array.isArray(raw.itineraryTeaser)
    ? raw.itineraryTeaser
        .filter((item): item is string => typeof item === 'string')
        .map((item) => scrubFlightMentions(item, ''))
        .filter(Boolean)
        .slice(0, 3)
    : [];

  const next: Record<string, unknown> = {
    ...raw,
    tripType: STAY_LOCAL_TRIP_TYPE,
    localRange: range,
    destination: range === 'in-town' ? home : destination,
    city: range === 'in-town' ? home : city || destination,
    description,
    whyItFits,
    highlights: highlights.length ? highlights : ['Neighbourhoods', 'Food', 'A walk'],
    groundTravel: normalizeGroundTravel(raw.groundTravel, range),
    originCountry: typeof raw.originCountry === 'string' ? raw.originCountry.trim() : undefined,
  };
  next.itineraryTeaser = teaser;
  delete next.flightBand;
  delete next.stops;
  delete next.stopPreviews;
  return next;
}

export function stayLocalSystemPrompt(range: LocalRange, from: string): string {
  const home = from.trim() || 'the home city';
  const shared = `You are planning a stay-local trip from ${home}. Output JSON only.
No planes. Do not mention airports, airfare, flights, or flying.
Each suggestion is ONE stop. Do not include a "stops" array.
originCountry is the home country name (Canada, United States), not a province or state.
country is the destination country name, the same way.`;

  if (range === 'in-town') {
    return `${shared}
Output exactly 1 suggestion: a few days in ${home} itself, including nearby neighbourhoods in the same city.
city and destination are ${home}.
groundTravel is { "mode": "transit", "minutes": 20-40 }.
hotelBand is an optional staycation hotel, not the point of the trip.
itineraryTeaser has 3 short lines about neighbourhoods, food, and a walking tour.
highlights include a walking tour.`;
  }

  const radius =
    range === 'day'
      ? 'about 2 hours (at most 150 minutes) by car, ferry, or transit'
      : 'about 5 hours (at most 6 hours) by car, ferry, or train';
  const examples =
    range === 'day'
      ? 'If the home city is in or beside Vancouver, good examples are Squamish, Bowen Island, and Whistler. Use different examples when the home city is somewhere else.'
      : 'If the home city is in or beside Vancouver, include a spread such as Tofino, the Okanagan, Victoria, and Seattle when they fit. Seattle is the United States. The others are Canada. Use different places when the home city is somewhere else.';

  return `${shared}
Output exactly 6 suggestions. Each is a different single destination within ${radius} of ${home}.
Do not suggest ${home} itself, or a neighbourhood inside it.
${examples}
groundTravel is { "mode": "drive" | "ferry" | "transit" | "train", "minutes": number }.
minutes is the rough one-way time and must fit the range.
whyItFits is one sentence about the traveler's vibes.
Do not combine two towns into one suggestion.`;
}

export function stayLocalUserPrompt(args: {
  range: LocalRange;
  from: string;
  startDate?: string | null;
  endDate?: string | null;
  tripDuration?: number | null;
  dateMode?: string | null;
  flexibleMonths?: string[] | null;
  flexibleLength?: string | null;
  adults: number;
  kids: number;
  budgetAmount?: number | null;
  vibes?: string[];
  additionalDetails?: string | null;
}): string {
  const lines = [
    `Home city: ${args.from}`,
    `How far: ${localRangeLabel(args.range)}`,
    aiDateLine({
      startDate: args.startDate,
      endDate: args.endDate,
      tripDuration: args.tripDuration ?? (args.dateMode === 'flexible' ? 7 : 3),
      dateMode: args.dateMode,
      flexibleMonths: args.flexibleMonths,
      flexibleLength: args.flexibleLength,
    }),
    `Travelers: ${args.adults} adults${args.kids ? ` + ${args.kids} kids` : ''}`,
    `Total budget for everyone: $${args.budgetAmount ?? 2000}. Do not reserve any of it for airfare.`,
    `Interests: ${args.vibes?.length ? args.vibes.join(', ') : 'general'}`,
    args.additionalDetails ? `Notes: ${args.additionalDetails}` : '',
    'Each object needs: id, destination, country, city, originCountry, fitScore, description, weather{temp,condition,icon}, crowdLevel, seasonality, estimatedTotal, hotelBand{min,max,style,area}, highlights, whyItFits, itineraryTeaser, groundTravel{mode,minutes}.',
    'Do not include flightBand.',
  ];
  return lines.filter(Boolean).join('\n');
}
