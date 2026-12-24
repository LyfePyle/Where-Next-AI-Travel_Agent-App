'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef } from 'react';
import { shortStopLabel } from '@/lib/place-names';
import { tripDayNumberById } from '@/lib/trip-day-count';
import { cityPinForDay } from '@/lib/day-map-view';
import { itineraryDayMapPoints } from '@/lib/itinerary-map-points';
import { useRouteMapPins } from '@/components/maps/useRouteMapPins';
import type { TripItineraryDay } from '@/types/itinerary';
import type { TripStop } from '@/types/trip';

const LeafletTripMap = dynamic(() => import('@/components/maps/LeafletTripMap'), {
  ssr: false,
  loading: () => (
    <div
      style={{
        height: 200,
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

interface TripItineraryMapProps {
  tripId: string;
  stops: TripStop[];
  days: TripItineraryDay[];
  selectedDayId: string | null;
  highlightedPointId?: string | null;
  onSelectDay: (dayId: string) => void;
}

export default function TripItineraryMap({
  tripId,
  stops,
  days,
  selectedDayId,
  highlightedPointId = null,
  onSelectDay,
}: TripItineraryMapProps) {
  const { pins, unresolved, loading, error } = useRouteMapPins(tripId, stops);
  const selectedDay = days.find((d) => d.id === selectedDayId) ?? null;
  const dayPlace = cityPinForDay(stops, selectedDay?.stop_id, pins);
  const selectedStop = dayPlace.stop;
  const cityPin = dayPlace.cityPin;
  const cityName = cityPin?.city || selectedStop?.city?.trim() || 'Stop';
  const stored = dayPlace.anchor
    ? { lat: dayPlace.anchor.lat, lon: dayPlace.anchor.lng }
    : null;

  const otherStops = useMemo(
    () =>
      stops
        .filter((stop) => stop.id !== selectedStop?.id)
        .map((stop) => {
          const coords = cityPinForDay(stops, stop.id, pins).anchor;
          return coords;
        })
        .filter((coords): coords is { lat: number; lng: number } => coords != null),
    [stops, selectedStop?.id, pins]
  );

  const points = useMemo(
    () =>
      itineraryDayMapPoints(
        selectedDay,
        cityPin,
        stored ? { lat: stored.lat, lng: stored.lon } : null,
        otherStops
      ),
    [selectedDay, cityPin, stored, otherStops]
  );

  const orderedDays = useMemo(
    () =>
      stops.flatMap((stop) =>
        days.filter((d) => d.stop_id === stop.id).sort((a, b) => a.day_index - b.day_index)
      ),
    [stops, days]
  );
  const dayNumber = useMemo(() => tripDayNumberById(stops, days), [stops, days]);
  const chipRowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const row = chipRowRef.current;
    if (!row || !selectedDayId) return;
    const chip = row.querySelector<HTMLElement>(`[data-day-chip="${selectedDayId}"]`);
    if (!chip) return;
    const left = chip.offsetLeft - row.clientWidth / 2 + chip.clientWidth / 2;
    row.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
  }, [selectedDayId, orderedDays]);

  if (stops.length === 0) return null;

  const selectedNumber = selectedDay ? dayNumber.get(selectedDay.id) : null;
  const subtitle = selectedDay
    ? `Day ${selectedNumber ?? selectedDay.day_index}`
    : '';

  return (
    <div className="wn-card" style={{ marginBottom: 20, padding: 0, overflow: 'hidden' }}>
      <div
        className="wn-kicker"
        style={{
          padding: '10px 14px',
          borderBottom: '1px solid #EAE3D5',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <span>Day map</span>
        {subtitle && (
          <span style={{ textTransform: 'none', letterSpacing: 0, fontSize: 11, color: '#57534E' }}>
            {subtitle}
          </span>
        )}
      </div>

      {orderedDays.length > 1 && (
        <div
          ref={chipRowRef}
          role="tablist"
          aria-label="Itinerary days"
          style={{
            display: 'flex',
            flexWrap: 'nowrap',
            gap: 6,
            padding: '8px 12px',
            width: '100%',
            minWidth: 0,
            maxWidth: '100%',
            overflowX: 'auto',
            overscrollBehaviorX: 'contain',
            borderBottom: '1px solid #EAE3D5',
          }}
        >
          {orderedDays.map((day) => {
            const stop = stops.find((s) => s.id === day.stop_id);
            const selected = day.id === selectedDayId;
            const multiStop = stops.length > 1;
            const number = dayNumber.get(day.id) ?? day.day_index;
            const label = multiStop && stop
              ? `${shortStopLabel(stop)} · Day ${number}`
              : `Day ${number}`;
            return (
              <button
                key={day.id}
                type="button"
                role="tab"
                data-day-chip={day.id}
                aria-selected={selected}
                onClick={() => onSelectDay(day.id)}
                className={`wn-chip shrink-0 whitespace-nowrap touch-manipulation${selected ? ' is-selected' : ''}`}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      <div style={{ padding: '12px 14px' }}>
        {loading && points.length === 0 && (
          <p style={{ fontSize: 13, color: '#A8A29E', margin: '8px 0' }}>Loading map…</p>
        )}
        {error && !loading && points.length === 0 && (
          <p style={{ fontSize: 13, color: '#B91C1C', margin: '8px 0' }}>{error}</p>
        )}
        {!loading && !error && points.length === 0 && (
          <p style={{ fontSize: 13, color: '#A8A29E', margin: '8px 0' }}>Location not found</p>
        )}
        {points.length > 0 && (
          <LeafletTripMap
            points={points}
            mode="points"
            highlightedPointId={highlightedPointId}
            height={200}
          />
        )}
        {!loading && points.length > 0 && unresolved.some((s) => s.stopId === selectedStop?.id) && (
          <p style={{ fontSize: 12, color: '#A8A29E', margin: '8px 0 0' }}>
            Location not found for {cityName}
          </p>
        )}
      </div>
    </div>
  );
}
