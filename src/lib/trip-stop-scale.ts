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

/**
 * Split trip nights as evenly as possible. Leftover nights go to the main
 * stop first, then the other stops in route order. Each stop keeps at least 2
 * nights when the trip is long enough.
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
  const base = Math.max(minEach, Math.floor(total / count));
  const assigned = Array.from({ length: count }, () => base);
  let leftover = total - base * count;
  const main = stops.length ? mainStopIndex(stops, city) : 0;
  const order = [main, ...Array.from({ length: count }, (_, index) => index).filter((index) => index !== main)];
  for (const index of order) {
    if (leftover <= 0) break;
    assigned[index] += 1;
    leftover -= 1;
  }
  if (leftover > 0) assigned[main] += leftover;
  return assigned;
}

export function nightsSplitLabel(stops: string[], nights: number[] | undefined): string {
  if (!stops.length) return '';
  if (!nights || nights.length !== stops.length) return stops.join(' → ');
  return stops.map((stop, index) => `${stop} ${nights[index]}n`).join(' · ');
}
