const MIN_NIGHTS_PER_STOP = 2;

function foldStop(value: string): string {
  return value.trim().toLowerCase();
}

/** How many towns a trip can hold if every stop gets at least 2 nights. */
export function maxStopsForNights(nights: number): number {
  const length = Number.isFinite(nights) ? Math.max(1, Math.round(nights)) : 7;
  return Math.max(1, Math.floor(length / MIN_NIGHTS_PER_STOP));
}

/** How many towns a region, island, or country trip should visit. */
export function stopCountRange(nights: number): { min: number; max: number; target: number } {
  const length = Number.isFinite(nights) ? Math.max(1, Math.round(nights)) : 7;
  const cap = maxStopsForNights(length);
  let min = 2;
  let max = 2;
  let target = 2;
  if (length <= 7) {
    min = 2;
    max = 2;
    target = 2;
  } else if (length <= 14) {
    min = 3;
    max = 3;
    target = 3;
  } else if (length <= 21) {
    min = 3;
    max = 4;
    target = 4;
  } else {
    min = 4;
    max = 5;
    target = 4;
  }
  return {
    min: Math.min(min, cap),
    max: Math.min(max, cap),
    target: Math.min(target, cap),
  };
}

/** Prefer the card city, then Ubud, then the first stop. */
export function mainStopIndex(stops: string[], city?: string): number {
  if (!stops.length) return 0;
  const cityKey = foldStop(city || '');
  if (cityKey) {
    const cityIndex = stops.findIndex((stop) => foldStop(stop) === cityKey);
    if (cityIndex >= 0) return cityIndex;
  }
  const ubud = stops.findIndex((stop) => foldStop(stop) === 'ubud');
  if (ubud >= 0) return ubud;
  return 0;
}

/** Drop stops that cannot each keep 2 nights, keeping the main stop. */
export function trimStopsForNights(stops: string[], nights: number, city?: string): string[] {
  const max = maxStopsForNights(nights);
  if (stops.length <= max) return stops;
  const main = mainStopIndex(stops, city);
  const kept = new Set<number>([main]);
  for (let i = 0; i < stops.length && kept.size < max; i++) kept.add(i);
  return stops.filter((_, index) => kept.has(index));
}

/** Keep a broad route inside the stop range for this trip length. */
export function capStopsForRange(stops: string[], nights: number, city?: string): string[] {
  const trimmed = trimStopsForNights(stops, nights, city);
  const max = stopCountRange(nights).max;
  if (trimmed.length <= max) return trimmed;
  const main = mainStopIndex(trimmed, city);
  const kept = new Set<number>([main]);
  for (let i = 0; i < trimmed.length && kept.size < max; i++) kept.add(i);
  return trimmed.filter((_, index) => kept.has(index));
}

const BASE_STOPS = new Set(['ubud', 'florence', 'siena', 'interlaken', 'zermatt']);
const ISLAND_STOPS = new Set([
  'nusa lembongan',
  'nusa penida',
  'lembongan',
  'penida',
  'gili trawangan',
  'gili meno',
  'gili air',
]);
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

type StopKind = 'base' | 'island' | 'beach' | 'town';

function stopKind(stop: string, city?: string): StopKind {
  const key = foldStop(stop);
  if (!key) return 'town';
  if (BASE_STOPS.has(key) || (city && foldStop(city) === key && !BEACH_STOPS.has(key) && !ISLAND_STOPS.has(key))) {
    return 'base';
  }
  if (ISLAND_STOPS.has(key)) return 'island';
  if (BEACH_STOPS.has(key)) return 'beach';
  return 'town';
}

function targetNights(kind: StopKind): number {
  if (kind === 'base') return 6;
  if (kind === 'island') return 5;
  if (kind === 'beach') return 4;
  return 4;
}

function maxPreferredNights(kind: StopKind): number {
  if (kind === 'base' || kind === 'island') return 6;
  if (kind === 'beach') return 4;
  return 5;
}

/**
 * Split trip nights by stop type. Culture bases and islands get 5-6 nights,
 * short beach towns get 3-4, and the nights still add up to the trip length.
 * Each stop keeps at least 2 nights when the trip is long enough.
 */
export function splitNightsAcrossStops(
  nights: number,
  stopsOrCount: number | string[],
  city?: string
): number[] {
  const stops = Array.isArray(stopsOrCount) ? stopsOrCount : [];
  const count = Math.max(1, Array.isArray(stopsOrCount) ? stopsOrCount.length : Math.round(stopsOrCount) || 1);
  const total = Math.max(count, Math.round(nights) || count);
  const minEach = total >= count * MIN_NIGHTS_PER_STOP ? MIN_NIGHTS_PER_STOP : 1;
  if (!stops.length) {
    const base = Math.max(minEach, Math.floor(total / count));
    const assigned = Array.from({ length: count }, () => base);
    let leftover = total - base * count;
    for (let i = 0; leftover > 0; i = (i + 1) % count) {
      assigned[i] += 1;
      leftover -= 1;
    }
    return assigned;
  }

  const kinds = stops.map((stop) => stopKind(stop, city));
  const assigned = kinds.map((kind) => Math.max(minEach, targetNights(kind)));
  let sum = assigned.reduce((acc, value) => acc + value, 0);

  const addOrder = kinds
    .map((kind, index) => ({ kind, index }))
    .sort((a, b) => {
      const rank = (kind: StopKind) => (kind === 'base' ? 0 : kind === 'island' ? 1 : kind === 'town' ? 2 : 3);
      return rank(a.kind) - rank(b.kind) || a.index - b.index;
    });
  const cutOrder = [...addOrder].reverse();

  let slack = 0;
  while (sum < total) {
    const next = addOrder.find(({ kind, index }) => assigned[index] < maxPreferredNights(kind) + slack);
    if (!next) {
      slack += 1;
      continue;
    }
    assigned[next.index] += 1;
    sum += 1;
  }
  while (sum > total) {
    let longest = -1;
    for (let index = 0; index < assigned.length; index += 1) {
      if (assigned[index] <= minEach) continue;
      if (longest < 0 || assigned[index] > assigned[longest]) longest = index;
    }
    if (longest < 0) break;
    assigned[longest] -= 1;
    sum -= 1;
  }
  return assigned;
}

export function nightsSplitLabel(stops: string[], nights: number[] | undefined): string {
  if (!stops.length) return '';
  if (!nights || nights.length !== stops.length) return stops.join(' → ');
  return stops.map((stop, index) => `${stop} ${nights[index]}n`).join(' · ');
}
