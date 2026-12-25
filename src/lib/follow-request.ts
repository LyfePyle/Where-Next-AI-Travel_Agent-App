import { airports } from '@/data/airports';
import { lookupIslandPlace } from '@/lib/island-places';
import { travelPlaceKind } from '@/lib/travel-places';
import { stopCountRange } from '@/lib/trip-stop-scale';

const BEACH_STOPS = new Set([
  'seminyak',
  'canggu',
  'sanur',
  'uluwatu',
  'nusa dua',
  'jimbaran',
  'lovina',
  'kuta',
  'legian',
  'amed',
]);

const BIG_CITIES = new Set([
  'rome',
  'milan',
  'naples',
  'turin',
  'florence',
  'venice',
  'bangkok',
  'jakarta',
  'paris',
  'london',
  'tokyo',
  'madrid',
  'barcelona',
]);

const STOP_WORDS = new Set([
  'and',
  'the',
  'with',
  'for',
  'from',
  'that',
  'this',
  'into',
  'onto',
  'over',
  'your',
  'trip',
  'days',
  'nights',
  'week',
  'weeks',
  'please',
  'want',
  'like',
  'some',
  'activities',
]);

export type RouteCheck = {
  ok: boolean;
  notes: string[];
};

function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function askedToStayInOneArea(details: string | undefined): boolean {
  const text = (details || '').toLowerCase();
  if (!text) return false;
  return (
    /\b(stay|staying|base|based)\b.{0,24}\b(one|same)\b.{0,16}\b(area|island|place|town|city|region)\b/.test(
      text
    ) ||
    /\bone (area|island|place|region)\b/.test(text) ||
    /\b(don't|do not|no) (move|hop|island[- ]hop)\b/.test(text)
  );
}

export function isCountryDestination(destination: string | null | undefined): boolean {
  const raw = (destination || '').trim();
  if (!raw) return false;
  if (travelPlaceKind(raw) === 'Country') return true;
  const head = raw.split(',')[0]?.trim() || raw;
  return travelPlaceKind(head) === 'Country';
}

function isTripShapePhrase(phrase: string): boolean {
  const text = phrase.trim().toLowerCase();
  if (/\b\d+\s+countries\b/.test(text)) return true;
  if (/^~?\d+\s*(nights?|days?|weeks?|months?)$/.test(text)) return true;
  if (/^(mid[- ]?(budget|range)|luxury|budget|cheap|affordable|comfortable|upscale|moderate)$/.test(text)) {
    return true;
  }
  return false;
}

export function requestPhrases(details: string | undefined): string[] {
  let text = (details || '').trim();
  if (!text) return [];
  const withMatch = text.match(/\bwith\b(.+)$/i);
  if (withMatch) text = withMatch[1].trim();
  return text
    .split(/,|;|\band\b/i)
    .map((part) => part.replace(/\bin multiple islands\b/i, '').trim())
    .filter((part) => part.length > 2 && !/^(no|not|without|avoid)\b/i.test(part))
    .filter((part) => !isTripShapePhrase(part));
}

const LAND_ACTIVITY_WORDS = [
  'jungle',
  'wildlife',
  'volcano',
  'hiking',
  'hike',
  'trek',
  'safari',
  'forest',
  'mountain',
  'waterfall',
];

const WATER_ACTIVITY_WORDS = [
  'diving',
  'dive',
  'snorkel',
  'surf',
  'swim',
  'kayak',
  'reef',
];

function isVagueLand(phrase: string): boolean {
  return /\bland activi/i.test(phrase);
}

function isVagueWater(phrase: string): boolean {
  return /\bwater activi/i.test(phrase);
}

function hasAnyWord(hay: string, words: string[]): boolean {
  return words.some((word) => hay.includes(word));
}

export function isRegionOrIslandStop(stop: string): boolean {
  const raw = (stop || '').trim();
  if (!raw) return false;
  const head = raw.split(',')[0]?.trim() || raw;
  if (travelPlaceKind(head) || travelPlaceKind(raw)) return true;
  const island = lookupIslandPlace(head) ?? lookupIslandPlace(raw);
  return Boolean(island?.dropAsStop);
}

export function wantsMultipleIslands(details: string | undefined): boolean {
  return /\bmultiple islands\b|\bseveral islands\b|\bdifferent islands\b/i.test(details || '');
}

export function avoidsBigCities(details: string | undefined): boolean {
  return /\bno big cities\b|\bavoid big cities\b|\bwithout big cities\b|\bno cities\b/i.test(
    details || ''
  );
}

function haystack(suggestion: {
  whyItFits?: string;
  description?: string;
  highlights?: unknown;
  stops?: unknown;
  stopPreviews?: Array<{ description?: string; highlights?: string[]; destination?: string }>;
}): string {
  const highlights = Array.isArray(suggestion.highlights)
    ? suggestion.highlights.map((item) => String(item || '')).join(' ')
    : '';
  const stops = Array.isArray(suggestion.stops)
    ? suggestion.stops.map((item) => String(item || '')).join(' ')
    : '';
  const previews = (suggestion.stopPreviews ?? [])
    .map((preview) =>
      [preview.destination, preview.description, ...(preview.highlights ?? [])].filter(Boolean).join(' ')
    )
    .join(' ');
  return fold([suggestion.whyItFits, suggestion.description, highlights, stops, previews].join(' '));
}

function phraseCovered(hay: string, phrase: string): boolean {
  if (isVagueLand(phrase)) return hasAnyWord(hay, LAND_ACTIVITY_WORDS);
  if (isVagueWater(phrase)) return hasAnyWord(hay, WATER_ACTIVITY_WORDS);
  const words = fold(phrase)
    .split(' ')
    .filter((word) => word.length > 3 && !STOP_WORDS.has(word));
  if (!words.length) return hay.includes(fold(phrase));
  return words.some((word) => hay.includes(word) || hay.includes(word.replace(/s$/, '')));
}

export function stopRegionsFor(
  stops: string[],
  given?: unknown
): string[] {
  const listed = Array.isArray(given) ? given.map((item) => String(item || '').trim()) : [];
  return stops.map((stop, index) => {
    if (listed[index]) return listed[index];
    const island = lookupIslandPlace(stop);
    if (island?.island) return island.island;
    return '';
  });
}

function countryRegionName(region: string, stop?: string): string {
  const island = lookupIslandPlace(stop || '') ?? lookupIslandPlace(region);
  if (island?.island) return island.island;
  return region;
}

function uniqueRegions(regions: string[]): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const region of regions) {
    const key = fold(region);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    names.push(region);
  }
  return names;
}

function knownStopCountry(stop: string): string | null {
  const island = lookupIslandPlace(stop);
  if (island?.country) return island.country;
  const key = fold(stop);
  const airport = airports.find((row) => fold(row.city) === key);
  if (airport?.country) return airport.country === 'UK' ? 'United Kingdom' : airport.country;
  return null;
}

function stopLeavesCountry(destination: string | null | undefined, stop: string): boolean {
  if (!isCountryDestination(destination)) return false;
  const wanted = fold((destination || '').split(',')[0] || '');
  const actual = knownStopCountry(stop);
  if (!actual) return false;
  const got = fold(actual);
  if (got === wanted) return false;
  if (wanted === 'united states' && (got === 'usa' || got === 'united states')) return false;
  if (wanted === 'usa' && got === 'united states') return false;
  return true;
}

function beachCluster(stops: string[], regions: string[]): boolean {
  const beach = stops
    .map((stop, index) => ({ stop: fold(stop), region: fold(regions[index] || '') }))
    .filter((row) => BEACH_STOPS.has(row.stop));
  if (beach.length < 3) return false;
  const areas = new Set(beach.map((row) => row.region || 'same'));
  return areas.size <= 1;
}

function beachHeavy(stops: string[]): boolean {
  const beach = stops.filter((stop) => BEACH_STOPS.has(fold(stop))).length;
  return beach >= 3 || (stops.length >= 3 && beach >= stops.length - 1);
}

export function askedCountryCount(details: string | undefined, destination?: string | null): number | null {
  const text = `${destination || ''} ${details || ''}`;
  const match = text.match(/\b(\d+)\s+countries\b/i);
  if (!match) return null;
  const count = parseInt(match[1], 10);
  if (!Number.isFinite(count) || count < 2) return null;
  return Math.min(8, count);
}

export function stopCountriesFor(
  stops: string[],
  given?: unknown
): string[] {
  const listed = Array.isArray(given) ? given.map((item) => String(item || '').trim()) : [];
  return stops.map((stop, index) => listed[index] || knownStopCountry(stop) || '');
}

export function checkRouteAgainstRequest(
  suggestion: {
    stops?: unknown;
    stopRegions?: unknown;
    stopCountries?: unknown;
    whyItFits?: string;
    description?: string;
    highlights?: unknown;
    stopPreviews?: Array<{ description?: string; highlights?: string[]; destination?: string }>;
  },
  opts: {
    destination?: string | null;
    nights: number;
    details?: string;
    tripType?: string | null;
    numberOfStops?: number | null;
  }
): RouteCheck {
  const notes: string[] = [];
  const stops = Array.isArray(suggestion.stops)
    ? suggestion.stops.map((stop) => String(stop || '').trim()).filter(Boolean)
    : [];
  const country = isCountryDestination(opts.destination);
  const range = stopCountRange(opts.nights);
  const askedCountries = askedCountryCount(opts.details, opts.destination);
  const multiCountry = opts.tripType === 'multi-country' || askedCountries != null;

  if (country && !multiCountry && stops.length && (stops.length < range.min || stops.length > range.max)) {
    notes.push(`This route has ${stops.length} stops. A ${opts.nights}-night country trip should have ${range.min === range.max ? range.min : `${range.min}-${range.max}`}.`);
  }
  if (multiCountry && stops.length) {
    const countries = uniqueRegions(stopCountriesFor(stops, suggestion.stopCountries));
    const need = askedCountries ?? Math.max(2, opts.numberOfStops ?? 2);
    if (countries.length < need) {
      notes.push(`This route covers ${countries.length} countries. The trip asks for ${need}.`);
    }
    if (stops.length < need) {
      notes.push(`This route has ${stops.length} stops. A ${need}-country trip needs at least one town in each.`);
    }
  }
  const regionStop = stops.find((stop) => isRegionOrIslandStop(stop));
  if (country && regionStop) {
    notes.push(`This route uses ${regionStop} instead of a town.`);
  }

  const regions = stopRegionsFor(stops, suggestion.stopRegions);
  const spreadNeeded =
    country &&
    opts.nights >= 14 &&
    !askedToStayInOneArea(opts.details);
  if (spreadNeeded && stops.length >= 2) {
    const known = uniqueRegions(regions.map((region, index) => countryRegionName(region, stops[index])));
    if (known.length <= 1) {
      notes.push('This route stays in one region or island.');
    }
  }
  if (wantsMultipleIslands(opts.details) && uniqueRegions(regions.map((region, index) => countryRegionName(region, stops[index]))).length <= 1) {
    notes.push('This route does not cover multiple islands.');
  }
  if (beachCluster(stops, regions)) {
    notes.push('This route repeats beach towns from the same area.');
  }

  const hay = haystack(suggestion);
  const fit = fold(suggestion.whyItFits || '');
  const phrases = requestPhrases(opts.details);
  for (const phrase of phrases) {
    if (!phraseCovered(hay, phrase)) {
      notes.push(`This route does not cover ${phrase}.`);
    }
  }
  if (phrases.some(isVagueLand) && beachHeavy(stops)) {
    notes.push('This route is mostly beach towns, with no real land stops.');
  }
  if (phrases.some(isVagueLand) && !hasAnyWord(fit, LAND_ACTIVITY_WORDS)) {
    notes.push('This route does not name a land activity such as jungle, wildlife, volcanoes, or hiking.');
  }
  if (phrases.some(isVagueWater) && !hasAnyWord(fit, WATER_ACTIVITY_WORDS)) {
    notes.push('This route does not name a water activity such as diving, snorkelling, or surfing.');
  }
  if (/\b(land|water) activities\b|\bland adventures\b|\bwater adventures\b/.test(fit)) {
    notes.push('This route repeats the vague request instead of naming the activity at each stop.');
  }
  if (avoidsBigCities(opts.details) && stops.some((stop) => BIG_CITIES.has(fold(stop)))) {
    notes.push('This route includes a big city.');
  }
  const outside = multiCountry ? undefined : stops.find((stop) => stopLeavesCountry(opts.destination, stop));
  if (outside) {
    notes.push(`This route leaves the country at ${outside}.`);
  }

  return { ok: notes.length === 0, notes };
}

export function wantsWildlifeOrLand(details: string | undefined): boolean {
  const text = details || '';
  return (
    requestPhrases(details).some(isVagueLand) ||
    /\b(wildlife|jungle|safari|orangutan|volcano|hiking|hike|trek|forest)\b/i.test(text)
  );
}

export function countryRouteRules(details: string | undefined): string {
  const lines = [
    '- At least 2 of the 4 routes use the country\'s best-known places for what was asked. The others can be less obvious.',
    '- Order stops so each move is sensible, with no zigzags.',
  ];
  if (wantsWildlifeOrLand(details)) {
    lines.push(
      '- For wildlife, jungle, or land requests, include the country\'s signature experience in at least one route.'
    );
  }
  return lines.join('\n');
}

export function requestRuleText(details: string | undefined): string {
  const phrases = requestPhrases(details);
  if (!phrases.length && !avoidsBigCities(details) && !wantsMultipleIslands(details)) return '';
  const lines = [
    'MUST FOLLOW THE TRAVELLER REQUEST. These are rules, not optional notes.',
    ...phrases.map((phrase) => `- Every route must cover: ${phrase}`),
  ];
  if (wantsMultipleIslands(details)) {
    lines.push('- Every route must use more than one island.');
  }
  if (avoidsBigCities(details)) {
    lines.push('- Do not use big cities.');
  }
  if (phrases.some(isVagueLand)) {
    lines.push(
      '- Read "land activities" broadly: jungle, wildlife, volcanoes, or hiking. A beach town is not a land stop.'
    );
  }
  if (phrases.some(isVagueWater)) {
    lines.push('- Read "water activities" broadly: diving, snorkelling, surfing, or similar.');
  }
  if (phrases.some(isVagueLand) || phrases.some(isVagueWater)) {
    lines.push('- Name the actual activity at each stop. Do not repeat "land activities" or "water activities".');
  }
  lines.push('- whyItFits must say which stop covers which request.');
  lines.push('- stops must be English town names, never an island, region, or country name.');
  lines.push('- Stay inside the chosen country.');
  return lines.join('\n');
}
