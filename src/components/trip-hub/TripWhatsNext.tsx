'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  deriveBookingItems,
  listBookingItems,
  type BookingListItem,
  type ItineraryDayInput,
  type SavedBooking,
} from '@/lib/booking-items';
import type { LocalRange } from '@/lib/stay-local';
import { typicalWeatherForMonth, type TypicalWeather } from '@/lib/typical-weather';
import { formatTripDate } from '@/lib/trip-stops';
import type { TripStop } from '@/types/trip';

interface TripWhatsNextProps {
  tripId: string;
  stops: TripStop[];
  adults: number;
  kids: number;
  origin?: string;
  stayLocal?: LocalRange | null;
  storedLegs?: unknown;
  startDate?: string | null;
  onOpenBookings: () => void;
  onOpenItinerary?: () => void;
}

function placeOf(item: BookingListItem): string {
  return item.destination?.split(',')[0]?.trim() || 'your trip';
}

function stepSentence(item: BookingListItem): string {
  if (item.kind === 'stay') return `Book your stay in ${placeOf(item)}`;
  return item.title;
}

function stepButton(item: BookingListItem): string {
  if (item.kind === 'stay') return 'Find a stay';
  if (item.kind === 'flights') return 'Find flights';
  return 'Find';
}

export default function TripWhatsNext({
  tripId,
  stops,
  adults,
  kids,
  origin,
  stayLocal,
  storedLegs,
  onOpenBookings,
  onOpenItinerary,
}: TripWhatsNextProps) {
  const [days, setDays] = useState<ItineraryDayInput[]>([]);
  const [saved, setSaved] = useState<SavedBooking[]>([]);
  const [ready, setReady] = useState(false);

  const stopsKey = stops
    .map((stop) => `${stop.id}|${stop.city ?? ''}|${stop.startDate}|${stop.endDate}|${stop.nights ?? ''}`)
    .join(';');

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    Promise.all([
      fetch(`/api/trips/${tripId}/itinerary`).then(async (res) =>
        res.ok ? ((await res.json()) as { days?: ItineraryDayInput[] }) : { days: [] }
      ),
      fetch(`/api/trips/${tripId}/bookings`).then(async (res) =>
        res.ok ? ((await res.json()) as { items?: SavedBooking[] }) : { items: [] }
      ),
    ])
      .then(([itinerary, bookings]) => {
        if (cancelled) return;
        setDays(Array.isArray(itinerary.days) ? itinerary.days : []);
        setSaved(Array.isArray(bookings.items) ? bookings.items : []);
      })
      .catch(() => {
        if (!cancelled) {
          setDays([]);
          setSaved([]);
        }
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [tripId, stopsKey]);

  const items = useMemo(
    () =>
      listBookingItems(
        deriveBookingItems({ stops, days, adults, kids, origin, stayLocal, storedLegs }),
        saved
      ),
    [stops, days, adults, kids, origin, stayLocal, storedLegs, saved]
  );

  const bookingRows = items.filter((item) => !item.itemKey.startsWith('prep:'));
  const booked = bookingRows.filter((item) => item.status === 'booked').length;
  const next = bookingRows.find((item) => item.status !== 'booked') ?? null;

  return (
    <section style={{ marginBottom: '1.75rem' }}>
      <p style={{ margin: '0 0 10px', fontSize: 13, color: '#78716C' }}>
        {ready ? `${booked} of ${bookingRows.length} booked` : 'Checking what’s booked…'}
      </p>
      {ready && next && (
        <div
          style={{
            background: '#fff',
            border: '1px solid #EAE3D5',
            borderRadius: 16,
            padding: '1rem 1.1rem',
            display: 'flex',
            justifyContent: 'space-between',
            gap: 12,
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 12, color: '#78716C', marginBottom: 4 }}>What’s next</div>
            <div style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.3 }}>{stepSentence(next)}</div>
          </div>
          <button
            type="button"
            onClick={onOpenBookings}
            style={{
              background: '#1C1917',
              color: '#fff',
              border: 'none',
              borderRadius: 999,
              padding: '10px 16px',
              fontSize: 14,
              fontWeight: 600,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            {stepButton(next)}
          </button>
        </div>
      )}
      {ready && !next && bookingRows.length === 0 && (
        <div
          style={{
            background: '#fff',
            border: '1px solid #EAE3D5',
            borderRadius: 16,
            padding: '1rem 1.1rem',
            display: 'flex',
            justifyContent: 'space-between',
            gap: 12,
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 12, color: '#78716C', marginBottom: 4 }}>What’s next</div>
            <div style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.3 }}>Your plan is on the itinerary</div>
          </div>
          {onOpenItinerary && (
            <button
              type="button"
              onClick={onOpenItinerary}
              style={{
                background: '#1C1917',
                color: '#fff',
                border: 'none',
                borderRadius: 999,
                padding: '10px 16px',
                fontSize: 14,
                fontWeight: 600,
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              Open itinerary
            </button>
          )}
        </div>
      )}
      {ready && !next && bookingRows.length > 0 && (
        <div
          style={{
            background: '#fff',
            border: '1px solid #EAE3D5',
            borderRadius: 16,
            padding: '1rem 1.1rem',
            fontSize: 16,
            fontWeight: 600,
          }}
        >
          Everything on your list is booked
        </div>
      )}
    </section>
  );
}

export function TripMonthWeather({
  city,
  country,
  startDate,
}: {
  city: string;
  country?: string;
  startDate?: string | null;
}) {
  const [weather, setWeather] = useState<TypicalWeather | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    setWeather(undefined);
    typicalWeatherForMonth(city, country, startDate || undefined)
      .then((result) => {
        if (!cancelled) setWeather(result);
      })
      .catch(() => {
        if (!cancelled) setWeather(null);
      });
    return () => {
      cancelled = true;
    };
  }, [city, country, startDate]);

  const month = startDate
    ? formatTripDate(startDate, { month: 'long' }, 'en-US')
    : '';
  const summary =
    weather?.summary ||
    (month ? `Typical weather for ${month}` : 'Typical weather for your travel month');

  return (
    <section style={{ marginBottom: '1.75rem' }}>
      <div
        style={{
          fontFamily: 'monospace',
          fontSize: 10,
          textTransform: 'uppercase',
          letterSpacing: '0.1em',
          color: '#78716C',
          marginBottom: '0.65rem',
        }}
      >
        Weather
      </div>
      <div
        style={{
          background: '#fff',
          border: '1px solid #EAE3D5',
          borderRadius: 16,
          padding: '1rem 1.1rem',
        }}
      >
        <div style={{ fontSize: 16, fontWeight: 600 }}>{city}</div>
        <p style={{ margin: '6px 0 0', fontSize: 14, color: '#44403C' }}>
          {weather === undefined ? 'Looking up typical conditions…' : summary}
        </p>
      </div>
    </section>
  );
}
