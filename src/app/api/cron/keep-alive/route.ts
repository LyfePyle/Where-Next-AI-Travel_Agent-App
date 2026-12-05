import { NextRequest, NextResponse } from 'next/server';
import { createApiSupabaseClient } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get('authorization');

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return NextResponse.json({ error: 'Supabase is not configured' }, { status: 500 });
  }

  const supabase = createApiSupabaseClient();
  const { error } = await supabase.from('profiles').select('id').limit(1);

  if (error) {
    console.error('Supabase keep-alive query failed:', error.message);
    return NextResponse.json({ error: 'Keep-alive query failed' }, { status: 500 });
  }

  return NextResponse.json({ ok: true }, { status: 200 });
}
