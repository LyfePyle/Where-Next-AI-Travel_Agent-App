import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { supabaseFromCookies } from '@/lib/supabase-session';

type QueryError = { message?: string } | null;

function missingTable(error: QueryError): boolean {
  const message = error?.message ?? '';
  return /does not exist|schema cache|could not find the table/i.test(message);
}

async function ownRows<T>(query: PromiseLike<{ data: T[] | null; error: QueryError }>): Promise<T[]> {
  const { data, error } = await query;
  if (error) {
    if (missingTable(error)) return [];
    throw new Error(error.message || 'Could not read your data');
  }
  return data ?? [];
}

/**
 * Feedback grants INSERT only, so the signed-in client cannot read it.
 * Load this person's rows with the service role, filtered to their id.
 */
async function ownFeedback(userId: string, email: string | undefined): Promise<Record<string, unknown>[]> {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!serviceKey || !supabaseUrl) return [];

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await admin.from('feedback').select('*').eq('user_id', userId);
  if (error) {
    if (missingTable(error)) return [];
    throw new Error(error.message || 'Could not read your data');
  }

  const rows = (data ?? []) as Record<string, unknown>[];
  if (!email) return rows;

  const guests = await admin.from('feedback').select('*').eq('email', email).is('user_id', null);
  if (guests.error) {
    if (missingTable(guests.error)) return rows;
    throw new Error(guests.error.message || 'Could not read your data');
  }
  const seen = new Set(rows.map((row) => String(row.id)));
  for (const row of (guests.data ?? []) as Record<string, unknown>[]) {
    if (!seen.has(String(row.id))) rows.push(row);
  }
  return rows;
}

export async function GET() {
  const supabase = await supabaseFromCookies();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });

  try {
    const profileResult = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
    if (profileResult.error && !missingTable(profileResult.error)) {
      throw new Error(profileResult.error.message);
    }

    const trips = await ownRows(supabase.from('trips').select('*').eq('user_id', user.id));
    const tripIds = trips
      .map((trip) => (trip as { id?: string }).id)
      .filter((id): id is string => typeof id === 'string');

    const stops = trips.flatMap((trip) => {
      const row = trip as { id?: string; stops?: unknown };
      const list = Array.isArray(row.stops) ? row.stops : [];
      return list.map((stop) => ({ trip_id: row.id ?? null, stop }));
    });

    const [itineraryDays, things, expenses, feedback, bookingFiles] = await Promise.all([
      tripIds.length
        ? ownRows(supabase.from('trip_itinerary_days').select('*').in('trip_id', tripIds))
        : Promise.resolve([]),
      tripIds.length
        ? ownRows(supabase.from('trip_things').select('*').in('trip_id', tripIds))
        : Promise.resolve([]),
      ownRows(supabase.from('trip_expenses').select('*').eq('user_id', user.id)),
      ownFeedback(user.id, user.email),
      tripIds.length
        ? ownRows(
            supabase
              .from('trip_booking_status')
              .select('trip_id, item_key, file_name, storage_path')
              .in('trip_id', tripIds)
          )
        : Promise.resolve([]),
    ]);

    const body = {
      exported_at: new Date().toISOString(),
      profile: profileResult.data ?? null,
      trips,
      stops,
      itinerary_days: itineraryDays,
      things,
      expenses,
      feedback,
      booking_files: bookingFiles,
    };

    return new NextResponse(JSON.stringify(body, null, 2), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="where-next-data.json"',
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not download your data';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
