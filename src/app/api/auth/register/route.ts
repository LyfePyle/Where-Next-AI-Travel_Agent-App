import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { AGE_BLOCK_COOKIE, isAgeBlockCookie, underageResponse } from '@/lib/age-block';
import { assessDateOfBirth, calendarDateInTimeZone, UNDERAGE_MESSAGE } from '@/lib/age-dob';
import { recordAgeConfirmation, type AgeWriter } from '@/lib/age-confirmation';
import { supabaseFromCookies } from '@/lib/supabase-session';

export async function POST(req: NextRequest) {
  const jar = await cookies();
  if (isAgeBlockCookie(jar.get(AGE_BLOCK_COOKIE)?.value)) {
    return NextResponse.json({ underage: true, message: UNDERAGE_MESSAGE }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Enter your date of birth.' }, { status: 400 });
  }
  const record = body as Record<string, unknown>;
  const verdict = assessDateOfBirth(
    { year: record.year, month: record.month, day: record.day },
    calendarDateInTimeZone(new Date())
  );
  if (!verdict.ok && verdict.underage) return underageResponse();
  if (!verdict.ok) return NextResponse.json({ error: verdict.message }, { status: 400 });

  const name = typeof record.name === 'string' ? record.name.trim() : '';
  const email = typeof record.email === 'string' ? record.email.trim() : '';
  const password = typeof record.password === 'string' ? record.password : '';
  if (!name) return NextResponse.json({ error: 'Name is required' }, { status: 400 });
  if (!email) return NextResponse.json({ error: 'Email is required' }, { status: 400 });
  if (password.length < 6) {
    return NextResponse.json({ error: 'Password must be at least 6 characters long' }, { status: 400 });
  }

  const supabase = await supabaseFromCookies();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        name,
        age_confirmed: true,
      },
    },
  });
  if (error) {
    return NextResponse.json(
      { error: error.message || 'Failed to create account. Please try again.' },
      { status: 400 }
    );
  }
  const user = data.user;
  if (!user) {
    return NextResponse.json({ error: 'Failed to create account. Please try again.' }, { status: 500 });
  }

  const isNew = (user.identities ?? []).length > 0;
  if (isNew) await stampAge(supabase, { id: user.id, email: user.email ?? email });

  return NextResponse.json({ created: true, signedIn: Boolean(data.session) });
}

async function stampAge(
  sessionClient: Awaited<ReturnType<typeof supabaseFromCookies>>,
  user: { id: string; email: string | null }
) {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (serviceKey && url) {
    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const saved = await recordAgeConfirmation(admin as unknown as AgeWriter, user);
    if (saved === 'saved') return;
  }
  await recordAgeConfirmation(sessionClient as unknown as AgeWriter, user);
}
