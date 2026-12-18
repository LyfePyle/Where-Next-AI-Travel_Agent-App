import type { TripStop } from '@/types/trip';

function labelOf(stop: TripStop): string {
  return (stop.city || stop.destination.split(',')[0] || 'A stop').trim();
}

/** One sentence for the Done step, then the date note. */
export function describeRouteChange(before: TripStop[], after: TripStop[]): string {
  const bits: string[] = [];
  for (const stop of after) {
    if (!before.some((item) => item.id === stop.id)) bits.push(`${labelOf(stop)} added`);
  }
  for (const stop of before) {
    if (!after.some((item) => item.id === stop.id)) bits.push(`${labelOf(stop)} removed`);
  }
  after.forEach((stop, index) => {
    const previous = before.findIndex((item) => item.id === stop.id);
    if (previous >= 0 && previous !== index) {
      bits.push(`${labelOf(stop)} moves to stop ${index + 1}`);
    }
  });
  const detail = bits.length > 0 ? `${bits.join('. ')}.` : 'The route is updated.';
  return `${detail} Dates and travel between cities will update.`;
}

export function moveStopBy(stops: TripStop[], stopId: string, direction: -1 | 1): TripStop[] {
  const index = stops.findIndex((stop) => stop.id === stopId);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= stops.length) return stops;
  const next = stops.slice();
  const [row] = next.splice(index, 1);
  next.splice(target, 0, row);
  return next;
}
