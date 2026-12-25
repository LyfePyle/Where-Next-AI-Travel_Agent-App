import { airports } from '@/data/airports';
import { islandStayNames } from '@/lib/island-places';
import { isTravelPlaceName, travelPlaceKind, travelPlaceNames } from '@/lib/travel-places';

/**
 * Best-effort trip hints from homepage hero copy (chips + optional AI reply).
 * Used to open /plan-trip with the same params Suggestions already understands.
 */

export type HomeTripType = 'single' | 'multi-city' | 'multi-country' | 'surprise';

export type HomeTripHints = {
  destination: string;
  tripType: HomeTripType;
  tripDurationNights: number | null;
  budgetAmount: number;
  budgetStated: boolean;
  numberOfStops: number | null;
  tripLengthLabel: string;
};

/** Longer names first so "South East Asia" wins over a later city match. */
const KNOWN_REGIONS = [
  'Southeast Asia',
  'South East Asia',
  'South Asia',
  'East Asia',
  'Central America',
  'South America',
  'North America',
  'Western Europe',
  'Eastern Europe',
  'Northern Europe',
  'Southern Europe',
  'the Middle East',
  'Middle East',
  'the Caribbean',
  'the Balkans',
  'Scandinavia',
  'the Alps',
  'West Africa',
  'East Africa',
  'North Africa',
  'Oceania',
];

const KNOWN_CITIES = [
  'Tokyo',
  'Kyoto',
  'Osaka',
  'Japan',
  'Paris',
  'London',
  'Barcelona',
  'Rome',
  'Lisbon',
  'Amsterdam',
  'Berlin',
  'Dublin',
  'NYC',
  'New York',
  'San Francisco',
  'Los Angeles',
  'Mexico City',
  'Cancún',
  'Bangkok',
  'Singapore',
  'Seoul',
  'Sydney',
  'Dubai',
  'Istanbul',
  'Marrakech',
  'Cairo',
  'Cape Town',
  'Lima',
  'Cusco',
  'Santiago',
  'Reykjavik',
  'Santorini',
  'Athens',
  'Swiss Alps',
  'Zurich',
  'Vancouver',
  'Toronto',
  'Montreal',
  'Bali',
  'New Orleans',
];

/** Place names that are also ordinary English words. Match them only after to, in, or around. */
const AMBIGUOUS_PLACES = new Set([
  'nice',
  'reading',
  'reunion',
  'turkey',
  'china',
  'jersey',
  'georgia',
  'guinea',
]);

type CatalogPlace = {
  name: string;
  folded: string;
  kind: 'country' | 'region' | 'city';
};

function foldPlace(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const REGION_DISPLAY: Record<string, string> = {
  'South East Asia': 'Southeast Asia',
  'the Middle East': 'Middle East',
  'the Caribbean': 'Caribbean',
  'the Balkans': 'Balkans',
  'the Alps': 'Alps',
};

function displayPlace(name: string): string {
  return REGION_DISPLAY[name] ?? name;
}

let catalogCache: CatalogPlace[] | null = null;

function placeCatalog(): CatalogPlace[] {
  if (catalogCache) return catalogCache;
  const rows: CatalogPlace[] = [];
  const seen = new Set<string>();
  const add = (name: string, kind: CatalogPlace['kind']) => {
    const folded = foldPlace(name);
    if (!folded || folded.length < 3 || seen.has(folded)) return;
    seen.add(folded);
    rows.push({ name: displayPlace(name), folded, kind });
  };
  for (const place of travelPlaceNames()) {
    const kind = travelPlaceKind(place.name) === 'Country' ? 'country' : 'region';
    add(place.name, kind);
    for (const alias of place.aliases) add(alias, kind);
  }
  for (const city of KNOWN_CITIES) add(city, 'city');
  for (const city of islandStayNames()) add(city, 'city');
  for (const airport of airports) {
    add(airport.city, 'city');
    add(airport.country, 'country');
  }
  rows.sort((a, b) => b.folded.length - a.folded.length || a.folded.localeCompare(b.folded));
  catalogCache = rows;
  return rows;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function isMultiCountryPrompt(text: string): boolean {
  const t = text.toLowerCase();
  if (/\b\d+\s+countries\b/.test(t)) return true;
  if (/\bmulti[- ]?(city|country|stop)s?\b/.test(t)) return true;
  if (/\bseveral (cities|countries|stops)\b/.test(t)) return true;
  return KNOWN_REGIONS.some((region) => new RegExp(`\\b${escapeRegExp(region)}\\b`, 'i').test(text));
}

const ONE_COUNTRY_OR_ALPS = new Set([
  'tuscany',
  'toscana',
  'sicily',
  'sicilia',
  'swiss alps',
  'the alps',
  'alps',
  'amalfi coast',
  'patagonia',
  'bali',
]);

/** True when the chosen place itself covers more than one country. The Alps stay a region trip. */
export function destinationSpansCountries(destination: string | null | undefined): boolean {
  const raw = cleanDestinationText(destination || '');
  if (!raw) return false;
  const head = raw.split(',')[0]?.trim() || raw;
  const key = head.toLowerCase();
  if (ONE_COUNTRY_OR_ALPS.has(key)) return false;
  const kind = travelPlaceKind(head) ?? travelPlaceKind(raw);
  return kind === 'Continent' || kind === 'Region';
}

export function askedCountryCount(text: string | null | undefined): number | null {
  return guessCountryCount(text || '');
}

/** Several countries were asked for, or the destination itself spans countries. */
export function wantsMultiCountryTrip(
  destination: string | null | undefined,
  details?: string | null
): boolean {
  const text = `${destination || ''} ${details || ''}`;
  if (askedCountryCount(text) != null) return true;
  if (/\bseveral countries\b|\bmulti[- ]country\b|\bmultiple countries\b/i.test(text)) return true;
  const countries = uniquePlaceNames(guessPlacesFromText(text)).filter(
    (name) => travelPlaceKind(name) === 'Country'
  );
  if (countries.length >= 2) return true;
  return destinationSpansCountries(destination);
}

/** Drop a leftover comma from the place popup, then trim. */
export function cleanDestinationText(value: string): string {
  return value.replace(/[,\s]+$/g, '').replace(/^[,\s]+/g, '').trim();
}

/** True when the whole destination is a continent, region, or country, not a city. */
export function isRegionDestination(value: string): boolean {
  return isTravelPlaceName(cleanDestinationText(value));
}

type PlaceHit = { place: CatalogPlace; index: number };

function findPlaceHits(text: string, allowAmbiguous: boolean): PlaceHit[] {
  const folded = foldPlace(text);
  if (!folded) return [];
  const taken: Array<[number, number]> = [];
  const hits: PlaceHit[] = [];
  for (const place of placeCatalog()) {
    if (!allowAmbiguous && AMBIGUOUS_PLACES.has(place.folded)) continue;
    const pattern = new RegExp(
      `(?:^|[^a-z0-9])((?:the\\s+)?${escapeRegExp(place.folded)})(?![a-z0-9])`,
      'g'
    );
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(folded))) {
      const start = match.index + (match[0].length - match[1].length);
      const end = start + match[1].length;
      if (taken.some(([from, to]) => start >= from && end <= to)) continue;
      taken.push([start, end]);
      hits.push({ place, index: start });
    }
  }
  hits.sort((a, b) => a.index - b.index);
  return hits;
}

function prepositionSpans(text: string): Array<[number, number]> {
  const folded = foldPlace(text);
  const spans: Array<[number, number]> = [];
  const pattern = /\b(?:to|in|around)\s+/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(folded))) {
    const start = match.index + match[0].length;
    spans.push([start, Math.min(folded.length, start + 48)]);
  }
  return spans;
}

function hitsInSpans(hits: PlaceHit[], spans: Array<[number, number]>): PlaceHit[] {
  return hits.filter((hit) => spans.some(([start, end]) => hit.index >= start && hit.index < end));
}

/** Real place names found in the text, longest names first, case ignored. */
export function guessPlacesFromText(text: string): CatalogPlace[] {
  const spans = prepositionSpans(text);
  const ordinary = findPlaceHits(text, false);
  const preferred = hitsInSpans(ordinary, spans);
  if (preferred.length) return preferred.map((hit) => hit.place);

  const ambiguous = hitsInSpans(findPlaceHits(text, true), spans).filter((hit) =>
    AMBIGUOUS_PLACES.has(hit.place.folded)
  );
  if (ambiguous.length) return ambiguous.map((hit) => hit.place);
  return ordinary.map((hit) => hit.place);
}

function uniquePlaceNames(places: CatalogPlace[]): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const place of places) {
    if (seen.has(place.folded) || seen.has(foldPlace(place.name))) continue;
    seen.add(place.folded);
    seen.add(foldPlace(place.name));
    names.push(place.name);
  }
  return names;
}

export function guessDestinationFromText(...parts: string[]): string {
  const text = parts.filter(Boolean).join('\n');
  const names = uniquePlaceNames(guessPlacesFromText(text));
  if (names.length === 1) return names[0];
  if (names.length > 1) return names.join(' and ');
  return '';
}

export function guessBudgetUsdFromText(text: string): number {
  const lower = text.toLowerCase();
  const kMatch = text.match(/\$\s*([\d.]+)\s*k\b/i) || text.match(/\b([\d.]+)\s*k\s*(?:usd|dollars?)?\b/i);
  if (kMatch) return Math.round(parseFloat(kMatch[1]) * 1000) || 2000;
  const m = text.match(/\$\s*([\d,]+)/);
  if (m) return parseInt(m[1].replace(/,/g, ''), 10) || 2000;
  const under = lower.match(/under\s*\$?\s*([\d,]+)/);
  if (under) return parseInt(under[1].replace(/,/g, ''), 10) || 2000;
  if (/luxury|splurge|high[-\s]?end/.test(lower)) return 8000;
  if (/\bmid(?:[- ](?:range|budget))?|\bmoderate\b|\bcomfortable\b/.test(lower)) return 4500;
  if (/\bbudget\b|\bcheap\b|\baffordable\b/.test(lower)) return 2000;
  return 3000;
}

/** True when the text names a dollar amount or a budget style, not the default guess. */
export function budgetWasStated(text: string): boolean {
  if (typedBudgetLabel(text)) return true;
  const lower = text.toLowerCase();
  if (/under\s*\$?\s*[\d,]+/.test(lower)) return true;
  if (/luxury|splurge|high[-\s]?end/.test(lower)) return true;
  if (/\bmid(?:[- ](?:range|budget))?|\bmoderate\b|\bcomfortable\b/.test(lower)) return true;
  if (/\bbudget\b|\bcheap\b|\baffordable\b/.test(lower)) return true;
  return false;
}

const WORD_COUNTS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
};

function parseCountToken(token: string): number | null {
  if (/^\d+$/.test(token)) {
    const n = parseInt(token, 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  return WORD_COUNTS[token.toLowerCase()] ?? null;
}

export function guessTripDurationNights(text: string): number | null {
  const week = text.match(/\b(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*weeks?\b/i);
  if (week) {
    const n = parseCountToken(week[1]);
    if (n != null) return Math.max(1, n * 7);
  }
  const range = text.match(/(\d+)\s*[-–]\s*(\d+)\s*-?\s*days?/i);
  if (range) return Math.max(1, parseInt(range[2], 10));
  const days = text.match(/\b(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*-?\s*days?\b/i);
  if (days) {
    const n = parseCountToken(days[1]);
    if (n != null) return Math.max(1, n);
  }
  return null;
}

export function guessTripLengthLabel(text: string): string {
  const nights = guessTripDurationNights(text);
  if (nights != null) {
    if (nights % 7 === 0 && nights >= 14) return `${nights / 7} weeks`;
    return `${nights} days`;
  }
  return '7–14 days';
}

/** Dollar amount the person typed or the plan stated. Null when none was given. */
export function typedBudgetLabel(text: string): string | null {
  const kMatch = text.match(/\$\s*([\d.]+)\s*k\b/i);
  if (kMatch) {
    const amount = Math.round(parseFloat(kMatch[1]) * 1000);
    if (amount > 0) return `$${amount.toLocaleString()}`;
  }
  const m = text.match(/\$\s*([\d,]+)/);
  if (m) {
    const amount = parseInt(m[1].replace(/,/g, ''), 10);
    if (amount > 0) return `$${amount.toLocaleString()}`;
  }
  return null;
}

/** Style or pace only when the typed text or plan actually uses those words. */
export function statedStylePaceFromText(text: string): { style: string | null; pace: string | null } {
  const t = text.toLowerCase();
  const style =
    /luxury|splurge|high[-\s]?end/.test(t) ? 'Upscale' :
    /\bmid(?:[- ](?:range|budget))?|\bmoderate\b|\bcomfortable\b/.test(t) ? 'Mid' :
    /\bbudget\b|\bcheap\b|\baffordable\b/.test(t) ? 'Budget' :
    /family|kids/.test(t) ? 'Family' :
    /\bbalanced\b/.test(t) ? 'Balanced' :
    null;
  const pace =
    /relax|slow|chill|easy|not rushed/.test(t) ? 'Relaxed' :
    /pack|busy|adventure|hiking/.test(t) ? 'Active' :
    /\bexplorer\b/.test(t) ? 'Explorer' :
    null;
  return { style, pace };
}

export function guessCountryCount(text: string): number | null {
  const m = text.match(/\b(\d+)\s+countries\b/i);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  if (!Number.isFinite(n) || n < 2) return null;
  return Math.min(8, n);
}

export function guessStylePaceFromText(text: string): { style: string; pace: string } {
  const t = text.toLowerCase();
  const style =
    /luxury|splurge|high[-\s]?end/.test(t) ? 'Upscale' :
    /\bmid(?:[- ](?:range|budget))?|\bmoderate\b|\bcomfortable\b/.test(t) ? 'Mid' :
    /\bbudget\b|\bcheap\b|\baffordable\b/.test(t) ? 'Budget' :
    /family|kids/.test(t) ? 'Family' : 'Balanced';
  const pace =
    /relax|slow|chill|easy/.test(t) ? 'Relaxed' :
    /pack|busy|adventure|hiking/.test(t) ? 'Active' : 'Explorer';
  return { style, pace };
}

export function guessHomeTripHints(prompt: string, aiResponse = ''): HomeTripHints {
  const combined = `${prompt}\n${aiResponse}`;
  const fromPrompt = guessDestinationFromText(prompt);
  const destination = fromPrompt || guessDestinationFromText(aiResponse);
  const promptPlaces = uniquePlaceNames(guessPlacesFromText(prompt));
  const places = promptPlaces.length ? promptPlaces : uniquePlaceNames(guessPlacesFromText(aiResponse));
  const multi = places.length > 1 || isMultiCountryPrompt(combined);
  const multiCountry = wantsMultiCountryTrip(destination, combined);
  return {
    destination,
    tripType: multiCountry ? 'multi-country' : multi ? 'multi-city' : 'single',
    tripDurationNights: guessTripDurationNights(combined),
    budgetAmount: guessBudgetUsdFromText(combined),
    budgetStated: budgetWasStated(combined),
    numberOfStops: guessCountryCount(combined),
    tripLengthLabel: guessTripLengthLabel(combined),
  };
}

/** Same four chips as the homepage hero — Dashboard reuses these without cloning homepage AI. */
export const HOME_TRIP_PROMPT_CHIPS = [
  "I don't know where to go yet — help me narrow it down",
  '6 countries in Southeast Asia, ~6 weeks, mid budget',
  'A week in Tokyo for food, mid budget',
  'Italy for two weeks — romantic, not rushed',
] as const;

/** Empty prompt → bare planner; otherwise hints + the sentence as additionalDetails. */
export function planTripHrefFromPrompt(prompt: string): string {
  const trimmed = prompt.trim();
  if (!trimmed) return '/plan-trip';
  return buildPlanTripHrefFromHints(guessHomeTripHints(trimmed), {
    additionalDetails: trimmed,
  });
}

export function buildPlanTripHrefFromHints(
  hints: HomeTripHints,
  extra?: { additionalDetails?: string }
): string {
  const params = new URLSearchParams();
  const dest = hints.destination === 'Your trip' ? '' : hints.destination.trim();
  if (dest) params.set('destination', dest);
  params.set('tripType', hints.tripType);
  if (hints.tripDurationNights != null) {
    params.set('tripDuration', String(hints.tripDurationNights));
  }
  if (hints.budgetStated) {
    params.set('budgetAmount', String(hints.budgetAmount));
  }
  if (hints.numberOfStops != null) {
    params.set('numberOfStops', String(hints.numberOfStops));
  }
  const details = extra?.additionalDetails?.trim();
  if (details) params.set('additionalDetails', details.slice(0, 400));
  const qs = params.toString();
  return qs ? `/plan-trip?${qs}` : '/plan-trip';
}
