import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseFromCookies } from '@/lib/supabase-session';

const BUCKET = 'trip-documents';

type StorageItem = { name: string; id: string | null };

type AdminClient = {
  storage: {
    from: (bucket: string) => {
      list: (
        prefix: string,
        options: { limit: number; offset: number }
      ) => Promise<{ data: StorageItem[] | null; error: { message: string } | null }>;
      remove: (paths: string[]) => Promise<{ error: { message: string } | null }>;
    };
  };
  from: (table: string) => {
    select: (columns: string) => {
      eq: (column: string, value: string) => PromiseLike<{ data: { id?: string }[] | null }>;
      in: (column: string, values: string[]) => PromiseLike<{ data: { storage_path?: string | null }[] | null }>;
    };
    delete: () => {
      eq: (column: string, value: string) => Promise<{ error: { message?: string } | null }>;
    };
  };
  auth: {
    admin: {
      deleteUser: (id: string) => Promise<{ error: { message: string } | null }>;
    };
  };
};

async function listStoredFiles(admin: AdminClient, prefix: string): Promise<string[]> {
  const paths: string[] = [];
  let offset = 0;
  for (;;) {
    const { data, error } = await admin.storage.from(BUCKET).list(prefix, { limit: 100, offset });
    if (error || !data?.length) break;
    for (const item of data as StorageItem[]) {
      const path = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id) paths.push(path);
      else paths.push(...(await listStoredFiles(admin, path)));
    }
    if (data.length < 100) break;
    offset += data.length;
  }
  return paths;
}

async function deleteWhere(admin: AdminClient, table: string, column: string, value: string) {
  const { error } = await admin.from(table).delete().eq(column, value);
  if (!error) return;
  const message = error.message ?? '';
  if (/does not exist|schema cache|could not find/i.test(message)) return;
  throw new Error(message);
}

export async function POST(req: NextRequest) {
  const supabase = await supabaseFromCookies();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });

  const body = await req.json().catch(() => null);
  if (!body || body.confirm !== 'DELETE') {
    return NextResponse.json({ error: 'Type DELETE to confirm.' }, { status: 400 });
  }

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    return NextResponse.json({ error: 'Account deletion is not available yet.' }, { status: 500 });
  }

  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  }) as unknown as AdminClient;

  try {
    const { data: trips } = await admin.from('trips').select('id').eq('user_id', user.id);
    const tripIds = (trips ?? []).map((trip) => trip.id).filter((id): id is string => typeof id === 'string');

    const stored = new Set<string>(await listStoredFiles(admin, user.id));
    if (tripIds.length) {
      const { data: files } = await admin
        .from('trip_booking_status')
        .select('storage_path')
        .in('trip_id', tripIds);
      for (const row of files ?? []) {
        if (typeof row.storage_path === 'string' && row.storage_path) stored.add(row.storage_path);
      }
    }

    const paths = [...stored];
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await admin.storage.from(BUCKET).remove(paths.slice(i, i + 100));
      if (error && !/bucket not found|not found/i.test(error.message)) {
        throw new Error(error.message);
      }
    }

    await deleteWhere(admin, 'feedback', 'user_id', user.id);
    if (user.email) await deleteWhere(admin, 'feedback', 'email', user.email);
    await deleteWhere(admin, 'user_preferences', 'user_id', user.id);
    await deleteWhere(admin, 'affiliate_clicks', 'user_id', user.id);
    await deleteWhere(admin, 'place_suggestion_generations', 'user_id', user.id);

    const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
    if (deleteError) throw new Error(deleteError.message);

    return NextResponse.json({ deleted: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not delete the account';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
