'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { daysUntilTrip, formatTripDate, nightsBetween } from '@/lib/trip-stops';
import { cleanCityName } from '@/lib/place-display-name';
import { staySearchTown } from '@/lib/stay-gateway';
import type { TripStop } from '@/types/trip';

interface SavedTrip {
  id: string;
  title?: string;
  destination?: string;
  start_date?: string | null;
  end_date?: string | null;
  adults?: number | null;
  kids?: number | null;
  travelers?: number | null;
  stops?: TripStop[] | null;
}

interface BookingRow {
  item_key: string;
  status: string;
}

function labelsMatch(a: string, b: string) {
  const norm = (value: string) =>
    value
      .toLowerCase()
      .replace(/\btrip\b/g, '')
      .replace(/[^a-z0-9]+/g, '');
  const left = norm(a);
  const right = norm(b);
  if (!left || !right) return false;
  return left === right || left.includes(right) || right.includes(left);
}

function placeName(trip: SavedTrip): string {
  const stop = Array.isArray(trip.stops) ? trip.stops[0] : undefined;
  if (stop?.city?.trim()) {
    const city = cleanCityName(stop.city.trim());
    const country = stop.country?.trim();
    return country ? `${city}, ${country}` : city;
  }
  const destination = trip.destination?.trim() ?? '';
  const title = trip.title?.trim() ?? '';
  if (destination && !labelsMatch(destination, title)) return destination;
  return destination || title || 'Your trip';
}

function shortPlace(place: string): string {
  return place.split(',')[0]?.trim() || place;
}

function nextStep(trip: SavedTrip, bookings: BookingRow[] | null): string {
  const where = staySearchTown(shortPlace(placeName(trip))) || shortPlace(placeName(trip));
  if (!bookings) return `Book your stay in ${where}`;
  const done = new Set(
    bookings
      .filter((row) => row.status === 'booked' || row.status === 'done')
      .map((row) => row.item_key)
  );
  const stayId = trip.stops?.[0]?.id;
  const stayKey = stayId ? `stay:${stayId}` : null;
  if (stayKey && !done.has(stayKey)) return `Book your stay in ${where}`;
  if (!done.has('flights')) return `Book flights to ${where}`;
  return `Review your ${where} plan`;
}

function dateLine(trip: SavedTrip): string {
  const start = trip.start_date ?? '';
  const end = trip.end_date ?? '';
  if (!start) return 'Dates not set';
  const startLabel = formatTripDate(start, { day: 'numeric', month: 'short' });
  if (!end) return startLabel;
  const endLabel = formatTripDate(end, { day: 'numeric', month: 'short', year: 'numeric' });
  return `${startLabel} – ${endLabel}`;
}

export default function MyTripsPage() {
  const router = useRouter();
  const [trips, setTrips] = useState<SavedTrip[]>([]);
  const [steps, setSteps] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await fetch('/api/trips/save', { credentials: 'include' });
        if (res.status === 401) {
          router.push('/auth/login?redirectTo=/dashboard');
          return;
        }
        if (!res.ok) throw new Error('Failed to load trips');
        const data = await res.json();
        const list = (data.trips ?? []) as SavedTrip[];
        if (cancelled) return;
        setTrips(list);
        setLoading(false);
        const next: Record<string, string> = {};
        await Promise.all(
          list.map(async (trip) => {
            try {
              const bookingRes = await fetch(`/api/trips/${trip.id}/bookings`, { credentials: 'include' });
              const body = await bookingRes.json().catch(() => ({ items: [] }));
              const items = Array.isArray(body.items) ? (body.items as BookingRow[]) : [];
              next[trip.id] = nextStep(trip, bookingRes.ok ? items : null);
            } catch {
              next[trip.id] = nextStep(trip, null);
            }
          })
        );
        if (!cancelled) setSteps(next);
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load trips');
          setLoading(false);
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function handleDelete(tripId: string) {
    setDeleting(tripId);
    setConfirmDelete(null);
    try {
      const res = await fetch(`/api/trips/delete?id=${tripId}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to delete trip');
      }
      setTrips((prev) => prev.filter((trip) => trip.id !== tripId));
    } catch (err: unknown) {
      alert(`Could not delete trip: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setDeleting(null);
    }
  }

  return (
    <main style={{ minHeight: '100vh' }}>
      <div style={{ maxWidth: 880, margin: '0 auto', padding: '2rem 1.25rem 4rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, marginBottom: 28 }}>
          <h1 className="wn-h1">My trips</h1>
          <Link href="/plan-trip" className="wn-btn">
            Plan a new trip
          </Link>
        </div>

        {loading && <p className="text-muted text-sm">Loading your trips…</p>}

        {error && (
          <p className="text-danger text-sm">
            {error}
          </p>
        )}

        {!loading && !error && trips.length === 0 && (
          <div className="wn-card" style={{ padding: '2.5rem 1.5rem', textAlign: 'center' }}>
            <p className="wn-h2" style={{ marginBottom: 8 }}>No trips yet</p>
            <p className="text-body text-sm" style={{ margin: '0 0 16px' }}>Plan a trip, then it will show up here.</p>
            <Link href="/plan-trip" className="text-ink font-semibold">
              Plan a new trip
            </Link>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {trips.map((trip) => {
            const place = placeName(trip);
            const title = trip.title?.trim() || place;
            const showPlace = place && !labelsMatch(place, title);
            const start = trip.start_date ?? '';
            const end = trip.end_date ?? '';
            const nights = start && end ? nightsBetween(start, end) : null;
            const adults = trip.adults ?? trip.travelers ?? 1;
            const kids = trip.kids ?? 0;
            const daysLeft = start ? daysUntilTrip(start) : null;
            const step = steps[trip.id] ?? `Book your stay in ${shortPlace(place)}`;

            return (
              <article
                key={trip.id}
                className="wn-card"
                style={{ opacity: deleting === trip.id ? 0.5 : 1 }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
                  <div style={{ minWidth: 0 }}>
                    <h2 className="wn-h2">{title}</h2>
                    {showPlace && (
                      <p className="text-body text-sm" style={{ margin: '4px 0 0' }}>{place}</p>
                    )}
                  </div>
                  {daysLeft != null && daysLeft >= 0 && (
                    <span className="text-muted text-xs" style={{ whiteSpace: 'nowrap' }}>
                      {daysLeft === 0 ? 'Today' : `${daysLeft} days`}
                    </span>
                  )}
                </div>
                <p className="text-subtle text-sm" style={{ margin: '10px 0 0' }}>
                  {dateLine(trip)}
                  {nights != null ? ` · ${nights} night${nights === 1 ? '' : 's'}` : ''}
                  {` · ${adults} adult${adults === 1 ? '' : 's'}`}
                  {kids > 0 ? `, ${kids} ${kids === 1 ? 'child' : 'children'}` : ''}
                </p>
                <p style={{ margin: '8px 0 0', fontSize: 15, fontWeight: 600 }}>{step}</p>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 14, flexWrap: 'wrap' }}>
                  <Link href={`/my-trip/${trip.id}`} className="wn-btn">
                    Open
                  </Link>
                  {confirmDelete === trip.id ? (
                    <>
                      <button type="button" onClick={() => void handleDelete(trip.id)} className="wn-btn-text">
                        Confirm delete
                      </button>
                      <button type="button" onClick={() => setConfirmDelete(null)} className="wn-btn-text">
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button type="button" onClick={() => setConfirmDelete(trip.id)} className="wn-btn-text">
                      Delete
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </main>
  );
}
