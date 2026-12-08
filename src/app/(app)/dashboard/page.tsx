'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { daysUntilTrip, formatTripDate, nightsBetween } from '@/lib/trip-stops';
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
    const city = stop.city.trim();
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
  const where = shortPlace(placeName(trip));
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
    <main style={{ background: '#F5F0E8', minHeight: '100vh', color: '#1C1917' }}>
      <div style={{ maxWidth: 880, margin: '0 auto', padding: '2rem 1.25rem 4rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, marginBottom: 28 }}>
          <h1 style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 40, fontWeight: 500, margin: 0, letterSpacing: '-0.02em' }}>
            My trips
          </h1>
          <Link
            href="/plan-trip"
            style={{
              background: '#1C1917',
              color: '#fff',
              borderRadius: 999,
              padding: '10px 16px',
              fontSize: 14,
              fontWeight: 600,
              textDecoration: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            Plan a new trip
          </Link>
        </div>

        {loading && <p style={{ color: '#78716C', fontSize: 14 }}>Loading your trips…</p>}

        {error && (
          <p style={{ color: '#B91C1C', fontSize: 14 }}>
            {error}
          </p>
        )}

        {!loading && !error && trips.length === 0 && (
          <div style={{ background: '#fff', border: '1px solid #EAE3D5', borderRadius: 16, padding: '2.5rem 1.5rem', textAlign: 'center' }}>
            <p style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 22, margin: '0 0 8px' }}>No trips yet</p>
            <p style={{ color: '#57534E', fontSize: 14, margin: '0 0 16px' }}>Plan a trip, then it will show up here.</p>
            <Link href="/plan-trip" style={{ color: '#1C1917', fontWeight: 600 }}>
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
                style={{
                  background: '#fff',
                  border: '1px solid #EAE3D5',
                  borderRadius: 16,
                  padding: '1.15rem 1.2rem',
                  opacity: deleting === trip.id ? 0.5 : 1,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
                  <div style={{ minWidth: 0 }}>
                    <h2 style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 22, fontWeight: 500, margin: 0, lineHeight: 1.25 }}>
                      {title}
                    </h2>
                    {showPlace && (
                      <p style={{ margin: '4px 0 0', color: '#57534E', fontSize: 14 }}>{place}</p>
                    )}
                  </div>
                  {daysLeft != null && daysLeft >= 0 && (
                    <span style={{ fontSize: 12, color: '#78716C', whiteSpace: 'nowrap' }}>
                      {daysLeft === 0 ? 'Today' : `${daysLeft} days`}
                    </span>
                  )}
                </div>
                <p style={{ margin: '10px 0 0', fontSize: 14, color: '#44403C' }}>
                  {dateLine(trip)}
                  {nights != null ? ` · ${nights} night${nights === 1 ? '' : 's'}` : ''}
                  {` · ${adults} adult${adults === 1 ? '' : 's'}`}
                  {kids > 0 ? `, ${kids} ${kids === 1 ? 'child' : 'children'}` : ''}
                </p>
                <p style={{ margin: '8px 0 0', fontSize: 15, fontWeight: 600 }}>{step}</p>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 14, flexWrap: 'wrap' }}>
                  <Link
                    href={`/my-trip/${trip.id}`}
                    style={{
                      background: '#1C1917',
                      color: '#fff',
                      borderRadius: 999,
                      padding: '8px 16px',
                      fontSize: 14,
                      fontWeight: 600,
                      textDecoration: 'none',
                    }}
                  >
                    Open
                  </Link>
                  {confirmDelete === trip.id ? (
                    <>
                      <button type="button" onClick={() => void handleDelete(trip.id)} style={textButtonStyle}>
                        Confirm delete
                      </button>
                      <button type="button" onClick={() => setConfirmDelete(null)} style={textButtonStyle}>
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button type="button" onClick={() => setConfirmDelete(trip.id)} style={textButtonStyle}>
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

const textButtonStyle: CSSProperties = {
  background: 'transparent',
  border: 'none',
  color: '#78716C',
  fontSize: 13,
  cursor: 'pointer',
  padding: '8px 4px',
};
