'use client';

import dynamic from 'next/dynamic';
import { returnMapPoint, routeCaption } from '@/lib/route-caption';
import { sameCity, type ReturnCity } from '@/lib/return-city';
import { useRouteMapPins } from '@/components/maps/useRouteMapPins';
import type { TripStop } from '@/types/trip';

const LeafletTripMap = dynamic(() => import('@/components/maps/LeafletTripMap'), {
  ssr: false,
  loading: () => (
    <div
      style={{
        height: 280,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#F5F0E8',
        borderRadius: 8,
        color: '#A8A29E',
        fontSize: 13,
      }}
    >
      Loading map…
    </div>
  ),
});

interface TripRouteMapProps {
  tripId: string;
  stops: TripStop[];
  /** Tighter card for the desktop side column. */
  embedded?: boolean;
  returnFrom?: ReturnCity | null;
}

export default function TripRouteMap({
  tripId,
  stops,
  embedded = false,
  returnFrom = null,
}: TripRouteMapProps) {
  const { pins, unresolved, loading, error } = useRouteMapPins(tripId, stops);

  if (stops.length === 0) return null;

  const shownIds = new Set(stops.map((stop) => stop.id));
  const sorted = pins.filter((pin) => shownIds.has(pin.stopId)).sort((a, b) => a.order - b.order);
  const missing = unresolved.filter((stop) => shownIds.has(stop.stopId));
  const lastCity = sorted[sorted.length - 1]?.city || stops[stops.length - 1]?.city;
  const flyHome = Boolean(returnFrom?.city && lastCity && !sameCity(returnFrom.city, lastCity));
  const returnTo = flyHome ? returnMapPoint(returnFrom, sorted, stops) : null;
  const single = sorted.length === 1 && !flyHome;
  const caption = routeCaption(
    sorted.map((pin) => pin.city),
    flyHome ? returnFrom?.city : null,
    lastCity
  );

  return (
    <div
      style={{
        marginBottom: embedded ? 0 : '1.75rem',
        background: '#FAFAF9',
        border: '1px solid #EAE3D5',
        borderRadius: 12,
        overflow: 'hidden',
      }}
    >
      <div
        className="wn-kicker"
        style={{
          padding: '10px 14px',
          borderBottom: '1px solid #EAE3D5',
        }}
      >
        {single ? 'Map' : 'Trip route'}
      </div>

      <div style={{ padding: '12px 14px 8px' }}>
        {loading && (
          <p style={{ fontSize: 13, color: '#A8A29E', margin: '8px 0 12px' }}>Loading map…</p>
        )}
        {error && !loading && (
          <p style={{ fontSize: 13, color: '#B91C1C', margin: '8px 0 12px' }}>{error}</p>
        )}

        {!loading && sorted.length > 0 && (
          <>
            <LeafletTripMap
              pins={sorted}
              mode={single ? 'single' : 'route'}
              height={embedded ? 200 : 280}
              returnTo={returnTo}
            />
            {(sorted.length > 1 || flyHome) && caption && (
              <p
                style={{
                  fontSize: 11,
                  color: '#A8A29E',
                  marginTop: 8,
                  marginBottom: 4,
                  textAlign: 'center',
                }}
              >
                {caption}
              </p>
            )}
          </>
        )}

        {!loading && sorted.length === 0 && !error && (
          <p style={{ fontSize: 13, color: '#A8A29E', margin: '8px 0' }}>
            Location not found
          </p>
        )}
        {!loading && missing.length > 0 && sorted.length > 0 && (
          <p style={{ fontSize: 12, color: '#A8A29E', margin: '8px 0 4px' }}>
            Location not found for {missing.map((s) => s.city).join(', ')}
          </p>
        )}
      </div>
    </div>
  );
}
