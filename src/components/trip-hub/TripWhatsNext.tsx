'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  deriveBookingItems,
  listBookingItems,
  type BookingListItem,
  type ItineraryDayInput,
  type SavedBooking,
} from '@/lib/booking-items';
import { ensureLandCrossings } from '@/lib/ensure-land-crossings';
import type { LocalRange } from '@/lib/stay-local';
import { typicalWeatherForMonth, type TypicalWeather } from '@/lib/typical-weather';
import type { TripStop } from '@/types/trip';

interface TripWhatsNextProps {
  tripId: string;
  stops: TripStop[];
  adults: number;
  kids: number;
  origin?: string;
  originLat?: number | null;
  originLng?: number | null;
  stayLocal?: LocalRange | null;
  storedLegs?: unknown;
  returnFrom?: { city: string; country?: string | null; lat?: number | null; lng?: number | null } | null;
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
  originLat,
  originLng,
  stayLocal,
  storedLegs,
  returnFrom,
  onOpenBookings,
  onOpenItinerary,
}: TripWhatsNextProps) {
  const [days, setDays] = useState<ItineraryDayInput[]>([]);
  const [saved, setSaved] = useState<SavedBooking[]>([]);
  const [ready, setReady] = useState(false);
  const [crossingsReady, setCrossingsReady] = useState(0);
  const [crossingsLoaded, setCrossingsLoaded] = useState(false);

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

  useEffect(() => {
    let cancelled = false;
    setCrossingsLoaded(false);
    void ensureLandCrossings([
      { lat: originLat, lng: originLng },
      ...stops.map((stop) => ({ lat: stop.lat, lng: stop.lng })),
    ]).finally(() => {
      if (!cancelled) {
        setCrossingsReady((count) => count + 1);
        setCrossingsLoaded(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [originLat, originLng, stopsKey]);

  const items = useMemo(
    () =>
      listBookingItems(
        deriveBookingItems({ stops, days, adults, kids, origin, originLat, originLng, stayLocal, storedLegs, returnFrom }),
        saved
      ),
    [stops, days, adults, kids, origin, originLat, originLng, stayLocal, storedLegs, returnFrom, saved, crossingsReady]
  );

  const bookingRows = items.filter((item) => !item.itemKey.startsWith('prep:'));
  const booked = bookingRows.filter((item) => item.status === 'booked').length;
  const next = bookingRows.find((item) => item.status !== 'booked') ?? null;

  return (
    <section style={{ marginBottom: '1.75rem' }}>
      <p style={{ margin: '0 0 10px', fontSize: 13, color: '#78716C' }}>
        {ready && crossingsLoaded ? `${booked} of ${bookingRows.length} booked` : 'Checking what’s booked…'}
      </p>
      {ready && crossingsLoaded && next && (
        <div
          className="wn-card"
          style={{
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
            className="wn-btn"
            style={{ flexShrink: 0 }}
          >
            {stepButton(next)}
          </button>
        </div>
      )}
      {ready && crossingsLoaded && !next && bookingRows.length === 0 && (
        <div
          className="wn-card"
          style={{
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
              className="wn-btn"
              style={{ flexShrink: 0 }}
            >
              Open itinerary
            </button>
          )}
        </div>
      )}
      {ready && crossingsLoaded && !next && bookingRows.length > 0 && (
        <div className="wn-card" style={{ fontSize: 16, fontWeight: 600 }}>
          Everything on your list is booked
        </div>
      )}
    </section>
  );
}

export function TripMonthWeather({
  places,
}: {
  places: Array<{ city: string; country?: string; startDate?: string | null }>;
}) {
  const placeKey = places.map((place) => `${place.city}|${place.country ?? ''}|${place.startDate ?? ''}`).join(';');
  const [rows, setRows] = useState<Array<TypicalWeather | null | undefined>>(() =>
    places.map(() => undefined)
  );

  useEffect(() => {
    let cancelled = false;
    const list = placeKey
      ? placeKey.split(';').map((part) => {
          const [city, country, startDate] = part.split('|');
          return { city, country, startDate };
        })
      : [];
    setRows(list.map(() => undefined));
    list.forEach((place, index) => {
      typicalWeatherForMonth(place.city, place.country || undefined, place.startDate || undefined)
        .then((result) => {
          if (cancelled) return;
          setRows((prev) => {
            const next = [...prev];
            next[index] = result;
            return next;
          });
        })
        .catch(() => {
          if (cancelled) return;
          setRows((prev) => {
            const next = [...prev];
            next[index] = null;
            return next;
          });
        });
    });
    return () => {
      cancelled = true;
    };
  }, [placeKey]);

  const known = places
    .map((place, index) => ({ place, weather: rows[index] }))
    .filter((row): row is { place: (typeof places)[number]; weather: TypicalWeather } =>
      !!row.weather && row.weather.temp != null
    );
  if (known.length === 0) return null;

  return (
    <section style={{ marginBottom: '1.75rem' }}>
      <div className="wn-kicker mb-[0.65rem]">Weather</div>
      <div className="grid gap-3">
        {known.map(({ place, weather }) => (
          <div key={`${place.city}-${place.startDate ?? place.city}`} className="wn-card">
            <div className="font-serif" style={{ fontSize: 16, fontWeight: 500 }}>
              {place.city}
            </div>
            <p style={{ margin: '6px 0 0', fontSize: 14, color: '#44403C' }}>
              {weather.summary}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
