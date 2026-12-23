'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import BookingsTab from '@/components/trip-hub/BookingsTab';
import StopExploreButton from '@/components/trip-hub/StopExploreButton';
import StopNightsControl from '@/components/trip-hub/StopNightsControl';
import TripItineraryTab from '@/components/trip-hub/TripItineraryTab';
import TripRouteMap from '@/components/trip-hub/TripRouteMap';
import TripThingsList from '@/components/trip-hub/TripThingsList';
import { TripMonthWeather } from '@/components/trip-hub/TripWhatsNext';
import { shortStopLabel } from '@/lib/place-names';
import { geocodeContextForStop, formatTripDate } from '@/lib/trip-stops';
import { nightsOnStop } from '@/lib/split-stop-nights';
import { rememberStops } from '@/lib/remember-stops';
import { installFlightableCities, type FlightableCity } from '@/lib/nearest-airport';
import { useToast, ToastContainer } from '@/hooks/useToast';
import type { TripStop } from '@/types/trip';

interface StopTrip {
  id: string;
  start_date: string;
  end_date: string;
  adults: number;
  kids: number;
  origin_city: string | null;
  origin_lat: number | null;
  origin_lng: number | null;
  origin_country: string | null;
  legs: unknown;
  stops: TripStop[];
}

export default function StopPage({
  trip,
  stopId,
  flightableCities,
}: {
  trip: StopTrip;
  stopId: string;
  flightableCities?: FlightableCity[];
}) {
  if (flightableCities?.length) installFlightableCities(flightableCities);
  const router = useRouter();
  const { toasts, addToast, removeToast } = useToast();
  const [stops, setStops] = useState(trip.stops);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const savedKey = useRef<string | null>(null);
  const tripKey = trip.stops
    .map((stop) => `${stop.id}:${stop.nights ?? ''}:${stop.startDate}:${stop.endDate}`)
    .join('|');

  useEffect(() => {
    if (savedKey.current && tripKey !== savedKey.current) return;
    savedKey.current = null;
    setStops(trip.stops);
  }, [tripKey, trip.stops]);

  const index = stops.findIndex((stop) => stop.id === stopId);
  const stop = index >= 0 ? stops[index] : null;
  if (!stop) return null;

  const place = geocodeContextForStop(stop, stops);
  const city = place.city || shortStopLabel(stop);
  const nights = nightsOnStop(stop);
  const dates =
    stop.startDate && stop.endDate
      ? `${formatTripDate(stop.startDate, { day: 'numeric', month: 'short' })} – ${formatTripDate(stop.endDate, { day: 'numeric', month: 'short' })}`
      : '';
  const previous = index > 0 ? stops[index - 1] : null;
  const next = index < stops.length - 1 ? stops[index + 1] : null;

  function stopsKey(list: TripStop[]) {
    return list.map((item) => `${item.id}:${item.nights ?? ''}:${item.startDate}:${item.endDate}`).join('|');
  }

  async function undoChange() {
    const res = await fetch(`/api/trips/${trip.id}/chat/undo`, { method: 'POST' });
    const body = (await res.json().catch(() => ({}))) as { trip?: { stops?: TripStop[] } };
    if (!res.ok) {
      setSaveError('Could not undo that.');
      return;
    }
    const restored = body.trip?.stops;
    if (restored?.length) {
      savedKey.current = stopsKey(restored);
      setStops(restored);
      rememberStops(trip.id, restored);
    } else {
      savedKey.current = null;
    }
    setCanUndo(false);
    router.refresh();
  }

  async function saveNights(nextStops: TripStop[]) {
    setSaveError(null);
    const res = await fetch(`/api/trips/${trip.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stops: nextStops, recordUndo: true }),
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) throw new Error(body.error || 'Could not update the nights.');
    savedKey.current = stopsKey(nextStops);
    setStops(nextStops);
    rememberStops(trip.id, nextStops);
    setCanUndo(true);
    addToast('Nights updated', {
      variant: 'success',
      durationMs: 10000,
      actionLabel: 'Undo',
      onAction: () => {
        void undoChange();
      },
    });
    router.refresh();
  }

  return (
    <main className="max-w-xl mx-auto px-4 py-6">
      <Link href={`/my-trip/${trip.id}`} style={{ fontSize: 14, color: '#78716C' }}>
        Back to trip
      </Link>
      <h1 className="font-serif" style={{ fontSize: 28, fontWeight: 500, margin: '12px 0 4px' }}>
        {city}
        {place.country ? `, ${place.country}` : ''}
      </h1>
      <p style={{ margin: '0 0 12px', fontSize: 14, color: '#57534E' }}>
        {[dates, nights > 0 ? `${nights} night${nights === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ')}
      </p>
      <StopNightsControl
        stops={stops}
        stopId={stop.id}
        tripStart={trip.start_date || stops[0]?.startDate || ''}
        onSave={saveNights}
      />
      {saveError && <p style={{ color: '#B91C1C', fontSize: 13 }}>{saveError}</p>}
      {canUndo && (
        <button type="button" onClick={() => void undoChange()} className="wn-btn-outline" style={{ marginTop: 8 }}>
          Undo
        </button>
      )}
      <ToastContainer toasts={toasts} onDismiss={removeToast} />
      <div style={{ marginTop: 16 }}>
        <TripMonthWeather places={[{ city, country: place.country, startDate: stop.startDate }]} />
      </div>
      <section style={{ marginTop: 20 }}>
        <h2 className="font-serif" style={{ fontSize: 20, fontWeight: 500, marginBottom: 8 }}>
          Days
        </h2>
        <TripItineraryTab
          tripId={trip.id}
          stops={[stop]}
          active
          onlyStopId={stop.id}
        />
      </section>
      <section style={{ marginTop: 8 }}>
        <TripThingsList tripId={trip.id} stops={[stop]} onFinishPlan={() => undefined} />
      </section>
      <div style={{ margin: '8px 0 16px' }}>
        <StopExploreButton
          tripId={trip.id}
          stopId={stop.id}
          city={city}
          country={place.country || stop.country || ''}
        />
      </div>
      <section>
        <h2 className="font-serif" style={{ fontSize: 20, fontWeight: 500, marginBottom: 8 }}>
          Bookings
        </h2>
        <BookingsTab
          tripId={trip.id}
          adults={trip.adults}
          kids={trip.kids}
          origin={trip.origin_city || undefined}
          originLat={trip.origin_lat}
          originLng={trip.origin_lng}
          originCountry={trip.origin_country}
          stops={stops}
          storedLegs={trip.legs}
          focusStopId={stop.id}
        />
      </section>
      <section style={{ marginTop: 16 }}>
        <TripRouteMap tripId={trip.id} stops={[stop]} />
      </section>
      <nav style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginTop: 20 }}>
        {previous ? (
          <Link href={`/my-trip/${trip.id}/stop/${previous.id}`} prefetch={false}>Previous stop</Link>
        ) : (
          <span />
        )}
        {next ? <Link href={`/my-trip/${trip.id}/stop/${next.id}`} prefetch={false}>Next stop</Link> : <span />}
      </nav>
    </main>
  );
}
