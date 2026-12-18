import type { SampleItinerary } from '@/content/sample-itineraries';
import { datesFromTripDuration } from '@/lib/plan-trip-params';

function addUtcDays(iso: string, days: number): string {
  const date = new Date(`${iso}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Opens Plan Trip with these cities and nights, in this order. */
export function planTripHrefForItinerary(itinerary: SampleItinerary, now: Date = new Date()): string {
  const nights = itinerary.stops.reduce((sum, stop) => sum + stop.nights, 0);
  const params = new URLSearchParams();
  params.set('destination', itinerary.stops.map((stop) => stop.name).join(' → '));
  params.set('tripDuration', String(nights));
  const { startDate } = datesFromTripDuration(nights, now);

  if (itinerary.stops.length < 2) {
    params.set('tripType', 'single');
    params.set('destination', itinerary.stops[0]?.name ?? itinerary.title);
    params.set('startDate', startDate);
    params.set('endDate', addUtcDays(startDate, nights));
    return `/plan-trip?${params.toString()}`;
  }

  let cursor = startDate;
  const stops = itinerary.stops.map((stop, index) => {
    const start = cursor;
    const end = addUtcDays(cursor, stop.nights);
    cursor = end;
    return {
      id: `stop-${index}`,
      destination: stop.name,
      startDate: start,
      endDate: end,
    };
  });

  params.set('tripType', 'multi');
  params.set('numberOfStops', String(stops.length));
  params.set('startDate', startDate);
  params.set('endDate', cursor);
  params.set('stops', JSON.stringify(stops));
  return `/plan-trip?${params.toString()}`;
}
