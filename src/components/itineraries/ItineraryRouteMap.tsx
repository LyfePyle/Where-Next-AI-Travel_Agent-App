'use client';

import dynamic from 'next/dynamic';
import { coordsForStop } from '@/lib/itinerary-coords';
import type { ItineraryStop } from '@/content/sample-itineraries';
import type { RouteMapPin } from '@/components/maps/useRouteMapPins';

const LeafletTripMap = dynamic(() => import('@/components/maps/LeafletTripMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[280px] items-center justify-center rounded-lg bg-cream text-sm text-muted">
      Loading map…
    </div>
  ),
});

export default function ItineraryRouteMap({ stops }: { stops: ItineraryStop[] }) {
  const pins: RouteMapPin[] = stops.flatMap((stop, index) => {
    const coords = coordsForStop(stop.name, stop.country);
    if (!coords) return [];
    return [{
      stopId: `stop-${index}`,
      city: stop.name,
      country: stop.country,
      destination: stop.name,
      lat: coords.lat,
      lon: coords.lon,
      nights: stop.nights,
      order: index,
    }];
  });

  if (pins.length === 0) return null;

  return (
    <LeafletTripMap
      pins={pins}
      mode="route"
      height={320}
    />
  );
}
