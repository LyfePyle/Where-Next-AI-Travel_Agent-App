import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';
import StopPage from '@/components/trip-hub/StopPage';
import { normalizeTripStopsFromRow } from '@/lib/trip-stops';
import { ensureFlightableCities } from '@/lib/flight-airports';

export const metadata: Metadata = {
  title: 'Stop — Where Next',
  description: 'One stop on your trip: days, things to do, and bookings.',
};

export default async function MyTripStopPage({
  params,
}: {
  params: Promise<{ id: string; stopId: string }>;
}) {
  const { id, stopId } = await params;
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get: (name) => cookieStore.get(name)?.value,
        set: () => {},
        remove: () => {},
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: trip, error } = await supabase.from('trips').select('*').eq('id', id).single();
  if (error || !trip) notFound();
  if (trip.user_id && (!user || user.id !== trip.user_id)) {
    redirect(`/auth/login?next=/my-trip/${id}/stop/${stopId}`);
  }

  const stops = normalizeTripStopsFromRow(trip);
  if (!stops.some((stop) => stop.id === stopId)) notFound();

  return (
    <StopPage
      trip={{
        id: trip.id,
        start_date: trip.start_date ?? '',
        end_date: trip.end_date ?? '',
        adults: Number(trip.adults ?? trip.travelers ?? 2),
        kids: Number(trip.kids ?? 0),
        origin_city: trip.origin_city ?? null,
        origin_lat: typeof trip.origin_lat === 'number' ? trip.origin_lat : null,
        origin_lng: typeof trip.origin_lng === 'number' ? trip.origin_lng : null,
        origin_country: trip.origin_country ?? null,
        legs: trip.legs ?? null,
        stops,
      }}
      stopId={stopId}
      flightableCities={await ensureFlightableCities()}
    />
  );
}
