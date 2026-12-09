import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { isMissingColumnError, type HomePlace } from '@/lib/trip-context';

async function supabaseServer() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get: (name) => cookieStore.get(name)?.value,
        set: (name, value, options) => cookieStore.set({ name, value, ...options }),
        remove: (name, options) => cookieStore.set({ name, value: '', ...options }),
      },
    }
  );
}

function homeFromRow(row: Record<string, unknown> | null): HomePlace | null {
  const city = typeof row?.home_city === 'string' ? row.home_city.trim() : '';
  if (!city) return null;
  const lat = typeof row?.home_lat === 'number' ? row.home_lat : null;
  const lng = typeof row?.home_lng === 'number' ? row.home_lng : null;
  const country = typeof row?.home_country === 'string' ? row.home_country : null;
  return { city, lat, lng, country };
}

export async function GET() {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ home: null });

  const { data, error } = await supabase
    .from('profiles')
    .select('home_city, home_lat, home_lng, home_country')
    .eq('id', user.id)
    .maybeSingle();

  if (error) {
    if (isMissingColumnError(error)) return NextResponse.json({ home: null, pendingSql: true });
    return NextResponse.json({ home: null });
  }
  return NextResponse.json({ home: homeFromRow(data) });
}

export async function PUT(request: NextRequest) {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ saved: false }, { status: 401 });

  let body: {
    city?: unknown;
    lat?: unknown;
    lng?: unknown;
    country?: unknown;
    saveIfEmpty?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const city = typeof body.city === 'string' ? body.city.trim() : '';
  if (!city) return NextResponse.json({ error: 'Home city is required' }, { status: 400 });

  if (body.saveIfEmpty === true) {
    const { data: existing, error: readError } = await supabase
      .from('profiles')
      .select('home_city')
      .eq('id', user.id)
      .maybeSingle();
    if (readError && isMissingColumnError(readError)) {
      return NextResponse.json({ saved: false, pendingSql: true });
    }
    if (typeof existing?.home_city === 'string' && existing.home_city.trim()) {
      return NextResponse.json({ saved: false, kept: true });
    }
  }

  const lat = typeof body.lat === 'number' && Number.isFinite(body.lat) ? body.lat : null;
  const lng = typeof body.lng === 'number' && Number.isFinite(body.lng) ? body.lng : null;
  const country = typeof body.country === 'string' && body.country.trim() ? body.country.trim() : null;
  const patch = {
    home_city: city,
    home_lat: lat,
    home_lng: lng,
    home_country: country,
    updated_at: new Date().toISOString(),
  };

  // Update the signed-in user's own row. RLS allows this only when auth.uid() = id.
  const updated = await supabase
    .from('profiles')
    .update(patch)
    .eq('id', user.id)
    .select('home_city, home_lat, home_lng, home_country')
    .maybeSingle();

  if (updated.error) {
    if (isMissingColumnError(updated.error)) {
      return NextResponse.json({ saved: false, pendingSql: true });
    }
    return NextResponse.json({ error: 'Could not save home city' }, { status: 500 });
  }

  if (updated.data) {
    return NextResponse.json({ saved: true, home: homeFromRow(updated.data) });
  }

  const inserted = await supabase
    .from('profiles')
    .insert({ id: user.id, ...patch })
    .select('home_city, home_lat, home_lng, home_country')
    .maybeSingle();

  if (inserted.error) {
    if (isMissingColumnError(inserted.error)) {
      return NextResponse.json({ saved: false, pendingSql: true });
    }
    return NextResponse.json({ error: 'Could not save home city' }, { status: 500 });
  }
  if (!inserted.data) {
    return NextResponse.json({ error: 'Could not save home city' }, { status: 500 });
  }
  return NextResponse.json({ saved: true, home: homeFromRow(inserted.data) });
}
