import { mapLabelForCity } from '@/lib/place-names';
import { sameCity, type ReturnCity } from '@/lib/return-city';

export interface MapPoint {
  lat: number;
  lon: number;
  city: string;
}

/** Route caption. A fly-home city that is not the last stop is named at the end. */
export function routeCaption(
  cities: string[],
  returnCity?: string | null,
  lastStopCity?: string | null
): string {
  const labels = cities.map((city) => mapLabelForCity(city)).filter(Boolean);
  const home = (returnCity ?? '').trim();
  if (home && lastStopCity && !sameCity(home, lastStopCity)) {
    labels.push(`${mapLabelForCity(home)} (fly home)`);
  }
  return labels.join(' → ');
}

/** Coordinates for the dashed line back to the fly-home city. */
export function returnMapPoint(
  returnFrom: ReturnCity | null | undefined,
  pins: Array<{ city: string; lat: number; lon: number }>,
  stops: Array<{ city?: string; destination?: string; lat?: number; lng?: number }> = []
): MapPoint | null {
  if (!returnFrom?.city || pins.length === 0) return null;
  const last = pins[pins.length - 1];
  if (sameCity(returnFrom.city, last.city)) return null;

  if (typeof returnFrom.lat === 'number' && typeof returnFrom.lng === 'number') {
    return { lat: returnFrom.lat, lon: returnFrom.lng, city: returnFrom.city };
  }

  const pin = pins.find((item) => sameCity(item.city, returnFrom.city));
  if (pin) return { lat: pin.lat, lon: pin.lon, city: returnFrom.city };

  const stop = stops.find((item) => sameCity(item.city || item.destination, returnFrom.city));
  if (stop && typeof stop.lat === 'number' && typeof stop.lng === 'number') {
    return { lat: stop.lat, lon: stop.lng, city: returnFrom.city };
  }

  return null;
}
