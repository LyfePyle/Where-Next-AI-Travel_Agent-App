/** How many towns a region, island, or country trip should visit. */
export function stopCountRange(nights: number): { min: number; max: number; target: number } {
  const length = Number.isFinite(nights) ? Math.max(1, Math.round(nights)) : 7;
  if (length <= 7) return { min: 2, max: 2, target: 2 };
  if (length <= 14) return { min: 3, max: 3, target: 3 };
  if (length <= 21) return { min: 3, max: 4, target: 4 };
  return { min: 4, max: 5, target: 4 };
}

/** Split trip nights across stops, giving leftover nights to the first stops. */
export function splitNightsAcrossStops(nights: number, stopCount: number): number[] {
  const count = Math.max(1, Math.round(stopCount) || 1);
  const total = Math.max(count, Math.round(nights) || count);
  const base = Math.floor(total / count);
  const extra = total % count;
  return Array.from({ length: count }, (_, index) => base + (index < extra ? 1 : 0));
}

export function nightsSplitLabel(stops: string[], nights: number[] | undefined): string {
  if (!stops.length) return '';
  if (!nights || nights.length !== stops.length) return stops.join(' → ');
  return stops.map((stop, index) => `${stop} ${nights[index]}n`).join(' · ');
}
