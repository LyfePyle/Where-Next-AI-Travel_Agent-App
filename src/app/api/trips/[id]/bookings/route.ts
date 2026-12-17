import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import {
  bookingFilePath,
  isAllowedItemKey,
  type BookingStatus,
} from '@/lib/booking-items';
import { stripImageLocation } from '@/lib/strip-image-location';

const BUCKET = 'trip-documents';
const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const SETUP_HINT =
  'Bookings are not set up yet. Run supabase/migrations/20261207_trip_booking_status.sql in the Supabase SQL Editor, then refresh.';

async function supabaseServer() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get: (n) => cookieStore.get(n)?.value,
        set: (n, v, o) => cookieStore.set({ name: n, value: v, ...o }),
        remove: (n, o) => cookieStore.set({ name: n, value: '', ...o }),
      },
    }
  );
}

function missingSetup(error: { message?: string; code?: string } | null): boolean {
  if (!error) return false;
  const message = error.message ?? '';
  return (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    /trip_booking_status/i.test(message) ||
    /bucket not found/i.test(message) ||
    /trip-documents/i.test(message)
  );
}

function setupResponse() {
  return NextResponse.json({ error: SETUP_HINT, items: [] }, { status: 503 });
}

async function loadOwner(
  supabase: Awaited<ReturnType<typeof supabaseServer>>,
  tripId: string
) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };

  const { data: trip, error } = await supabase
    .from('trips')
    .select('id, user_id')
    .eq('id', tripId)
    .single();
  if (error || !trip) {
    return { error: NextResponse.json({ error: 'Trip not found' }, { status: 404 }) };
  }
  if (trip.user_id !== user.id) {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) };
  }
  return { user };
}

async function signFiles(
  supabase: Awaited<ReturnType<typeof supabaseServer>>,
  rows: Array<Record<string, unknown>>
) {
  return Promise.all(
    rows.map(async (row) => {
      const path = typeof row.storage_path === 'string' ? row.storage_path : '';
      let signed_url: string | null = null;
      if (path) {
        const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60 * 60);
        signed_url = data?.signedUrl ?? null;
      }
      return {
        item_key: row.item_key,
        status: row.status,
        title: row.title ?? null,
        day_label: row.day_label ?? null,
        file_name: row.file_name ?? null,
        signed_url,
      };
    })
  );
}

export async function GET(
  _: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await supabaseServer();
  const loaded = await loadOwner(supabase, id);
  if ('error' in loaded && loaded.error) return loaded.error;

  const { data, error } = await supabase
    .from('trip_booking_status')
    .select('item_key, status, title, day_label, file_name, storage_path, created_at')
    .eq('trip_id', id)
    .order('created_at');

  if (error) {
    if (missingSetup(error)) return setupResponse();
    console.error('bookings GET failed:', error);
    return NextResponse.json({ error: 'Failed to load bookings' }, { status: 500 });
  }

  const items = await signFiles(supabase, data ?? []);
  return NextResponse.json({ items });
}

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await supabaseServer();
  const loaded = await loadOwner(supabase, id);
  if ('error' in loaded && loaded.error) return loaded.error;

  let body: {
    item_key?: unknown;
    status?: unknown;
    title?: unknown;
    day_label?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const itemKey = typeof body.item_key === 'string' ? body.item_key.trim() : '';
  if (!isAllowedItemKey(itemKey)) {
    return NextResponse.json({ error: 'Unknown booking.' }, { status: 400 });
  }

  const status = body.status;
  const isPrep = itemKey.startsWith('prep:');
  const allowed: BookingStatus[] = isPrep ? ['to_book', 'done'] : ['to_book', 'booked'];
  if (typeof status !== 'string' || !allowed.includes(status as BookingStatus)) {
    return NextResponse.json({ error: 'Status is not valid for this row.' }, { status: 400 });
  }

  const title = cleanText(body.title, 120);
  const dayLabel = cleanText(body.day_label, 40);
  if (itemKey.startsWith('custom:') && !title) {
    return NextResponse.json({ error: 'Add a name for this booking.' }, { status: 400 });
  }

  const { data: existing, error: existingError } = await supabase
    .from('trip_booking_status')
    .select('title, day_label, file_name, storage_path')
    .eq('trip_id', id)
    .eq('item_key', itemKey)
    .maybeSingle();

  if (existingError) {
    if (missingSetup(existingError)) return setupResponse();
    console.error('bookings lookup failed:', existingError);
    return NextResponse.json({ error: 'Failed to save booking' }, { status: 500 });
  }

  const row = {
    trip_id: id,
    item_key: itemKey,
    status,
    title: itemKey.startsWith('custom:') ? title : existing?.title ?? null,
    day_label: itemKey.startsWith('custom:')
      ? dayLabel
      : status === 'booked' && dayLabel && /^wn:\d{4}-\d{2}-\d{2}\|\d{4}-\d{2}-\d{2}$/.test(dayLabel)
        ? dayLabel
        : status === 'to_book' && typeof existing?.day_label === 'string' && existing.day_label.startsWith('wn:')
          ? null
          : existing?.day_label ?? null,
    file_name: existing?.file_name ?? null,
    storage_path: existing?.storage_path ?? null,
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabase
    .from('trip_booking_status')
    .upsert(row, { onConflict: 'trip_id,item_key' });

  if (error) {
    if (missingSetup(error)) return setupResponse();
    console.error('bookings PUT failed:', error);
    return NextResponse.json({ error: 'Failed to save booking' }, { status: 500 });
  }

  return NextResponse.json({
    item: {
      item_key: itemKey,
      status,
      title: row.title,
      day_label: row.day_label,
      file_name: row.file_name,
    },
  });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await supabaseServer();
  const loaded = await loadOwner(supabase, id);
  if ('error' in loaded && loaded.error) return loaded.error;
  const { user } = loaded as { user: { id: string } };

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Attach a file.' }, { status: 400 });
  }

  const itemKey = String(form.get('item_key') ?? '').trim();
  if (!isAllowedItemKey(itemKey) || itemKey.startsWith('prep:')) {
    return NextResponse.json({ error: 'This row cannot hold a file.' }, { status: 400 });
  }

  const file = form.get('file');
  if (!(file instanceof File) || file.size <= 0) {
    return NextResponse.json({ error: 'Attach a PDF.' }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'That file is larger than 10 MB.' }, { status: 400 });
  }
  const type = file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : '');
  if (!ALLOWED_TYPES.has(type)) {
    return NextResponse.json({ error: 'Attach a PDF or a photo of the confirmation.' }, { status: 400 });
  }

  const { data: existing, error: existingError } = await supabase
    .from('trip_booking_status')
    .select('status, title, day_label, storage_path')
    .eq('trip_id', id)
    .eq('item_key', itemKey)
    .maybeSingle();

  if (existingError) {
    if (missingSetup(existingError)) return setupResponse();
    console.error('bookings file lookup failed:', existingError);
    return NextResponse.json({ error: 'Failed to save the file' }, { status: 500 });
  }

  if (itemKey.startsWith('custom:') && !existing?.title) {
    return NextResponse.json({ error: 'Save the booking before attaching a file.' }, { status: 400 });
  }

  const path = bookingFilePath(user.id, id, itemKey, file.name || 'confirmation.pdf');
  const original = new Uint8Array(await file.arrayBuffer());
  let bytes = original;
  let contentType = type;
  if (type.startsWith('image/')) {
    try {
      const stripped = stripImageLocation(original, type);
      const copy = new Uint8Array(stripped.bytes.byteLength);
      copy.set(stripped.bytes);
      bytes = copy;
      contentType = stripped.contentType;
    } catch {
      return NextResponse.json(
        { error: 'Could not remove location data from this photo.' },
        { status: 400 }
      );
    }
  }
  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, bytes, {
    contentType,
    upsert: true,
  });

  if (uploadError) {
    if (missingSetup(uploadError)) return setupResponse();
    console.error('bookings upload failed:', uploadError);
    return NextResponse.json({ error: 'Failed to save the file' }, { status: 500 });
  }

  if (existing?.storage_path && existing.storage_path !== path) {
    await supabase.storage.from(BUCKET).remove([existing.storage_path]);
  }

  const fileName = file.name.replace(/[/\\]/g, '').slice(0, 120) || 'confirmation.pdf';
  const { error: saveError } = await supabase.from('trip_booking_status').upsert(
    {
      trip_id: id,
      item_key: itemKey,
      status: existing?.status ?? 'to_book',
      title: existing?.title ?? null,
      day_label: existing?.day_label ?? null,
      file_name: fileName,
      storage_path: path,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'trip_id,item_key' }
  );

  if (saveError) {
    console.error('bookings file row failed:', saveError);
    return NextResponse.json({ error: 'Failed to save the file' }, { status: 500 });
  }

  const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60 * 60);
  return NextResponse.json({
    item: {
      item_key: itemKey,
      status: existing?.status ?? 'to_book',
      file_name: fileName,
      signed_url: signed?.signedUrl ?? null,
    },
  });
}

async function removeStoredFile(
  supabase: Awaited<ReturnType<typeof supabaseServer>>,
  path: string | null | undefined
) {
  if (!path) return null;
  const { error } = await supabase.storage.from(BUCKET).remove([path]);
  return error;
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await supabaseServer();
  const loaded = await loadOwner(supabase, id);
  if ('error' in loaded && loaded.error) return loaded.error;

  let body: { item_key?: unknown; remove_file?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const itemKey = typeof body.item_key === 'string' ? body.item_key.trim() : '';
  const removeFileOnly = body.remove_file === true;
  if (!isAllowedItemKey(itemKey) || itemKey.startsWith('prep:')) {
    return NextResponse.json({ error: 'This row cannot be changed that way.' }, { status: 400 });
  }
  if (!removeFileOnly && !itemKey.startsWith('custom:')) {
    return NextResponse.json({ error: 'Only a booking you added can be deleted.' }, { status: 400 });
  }

  const { data: existing, error: existingError } = await supabase
    .from('trip_booking_status')
    .select('status, title, day_label, file_name, storage_path')
    .eq('trip_id', id)
    .eq('item_key', itemKey)
    .maybeSingle();

  if (existingError) {
    if (missingSetup(existingError)) return setupResponse();
    console.error('bookings delete lookup failed:', existingError);
    return NextResponse.json({ error: 'Failed to update that booking' }, { status: 500 });
  }
  if (!existing) {
    return NextResponse.json({ error: 'That booking is already gone.' }, { status: 404 });
  }

  const storageError = await removeStoredFile(supabase, existing.storage_path);
  if (storageError) {
    if (missingSetup(storageError)) return setupResponse();
    console.error('bookings file delete failed:', storageError);
    return NextResponse.json({ error: 'Failed to remove the file' }, { status: 500 });
  }

  if (removeFileOnly) {
    const { error } = await supabase
      .from('trip_booking_status')
      .update({
        file_name: null,
        storage_path: null,
        updated_at: new Date().toISOString(),
      })
      .eq('trip_id', id)
      .eq('item_key', itemKey);

    if (error) {
      console.error('bookings file clear failed:', error);
      return NextResponse.json({ error: 'Failed to remove the file' }, { status: 500 });
    }

    return NextResponse.json({
      item: {
        item_key: itemKey,
        status: existing.status,
        title: existing.title,
        day_label: existing.day_label,
        file_name: null,
        signed_url: null,
      },
    });
  }

  const { error } = await supabase
    .from('trip_booking_status')
    .delete()
    .eq('trip_id', id)
    .eq('item_key', itemKey);

  if (error) {
    console.error('bookings DELETE failed:', error);
    return NextResponse.json({ error: 'Failed to delete that booking' }, { status: 500 });
  }

  return NextResponse.json({ deleted: itemKey });
}
