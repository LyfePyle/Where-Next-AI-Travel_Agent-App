import { kmBetween } from '@/lib/geocode-itinerary-block';

export type OrderedTourStop = {
  lat?: number;
  lng?: number;
  order?: number;
};

function hasCoord(stop: OrderedTourStop): stop is OrderedTourStop & { lat: number; lng: number } {
  return Number.isFinite(stop.lat) && Number.isFinite(stop.lng);
}

/**
 * Keep the first stop, then always walk to the closest remaining stop.
 * Stops without coordinates stay at the end.
 */
export function orderTourStops<T extends OrderedTourStop>(stops: T[]): T[] {
  const located = stops.filter(hasCoord);
  const rest = stops.filter((stop) => !hasCoord(stop));
  if (located.length < 2) {
    return stops.map((stop, index) => ({ ...stop, order: index + 1 }));
  }
  const pool = [...located].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const route: Array<T & { lat: number; lng: number }> = [pool.shift()!];
  while (pool.length > 0) {
    const here = route[route.length - 1];
    let best = 0;
    let bestKm = Infinity;
    for (let i = 0; i < pool.length; i += 1) {
      const km = kmBetween(
        { lat: here.lat, lng: here.lng },
        { lat: pool[i].lat, lng: pool[i].lng }
      );
      if (km < bestKm) {
        bestKm = km;
        best = i;
      }
    }
    route.push(pool.splice(best, 1)[0]);
  }
  return [...route, ...rest].map((stop, index) => ({ ...stop, order: index + 1 }));
}
