import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { AGE_BLOCK_COOKIE, isAgeBlockCookie, underageResponse } from '@/lib/age-block';
import { assessDateOfBirth, calendarDateInTimeZone, UNDERAGE_MESSAGE } from '@/lib/age-dob';
import { recordAgeConfirmation, resolveAgeConfirmation } from '@/lib/age-confirmation';
import { deleteUserAccount } from '@/lib/delete-account';
import { supabaseFromCookies } from '@/lib/supabase-session';

export async function GET() {
  const supabase = await supabaseFromCookies();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ confirmed: false }, { status: 401 });

  const age = await resolveAgeConfirmation(supabase, user);
  if (age.status === 'pending') return NextResponse.json({ confirmed: true, pendingSql: true });
  if (age.status === 'error') {
    return NextResponse.json({ error: 'Could not check age confirmation.' }, { status: 500 });
  }
  if (age.status === 'needs') return NextResponse.json({ confirmed: false });

  const { data } = await supabase
    .from('profiles')
    .select('age_confirmed_at')
    .eq('id', user.id)
    .maybeSingle();

  return NextResponse.json({
    confirmed: true,
    confirmedAt: data?.age_confirmed_at ?? null,
  });
}

export async function POST(req: NextRequest) {
  const jar = await cookies();
  if (isAgeBlockCookie(jar.get(AGE_BLOCK_COOKIE)?.value)) {
    return NextResponse.json({ underage: true, message: UNDERAGE_MESSAGE }, { status: 403 });
  }

  const supabase = await supabaseFromCookies();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Enter your date of birth.' }, { status: 400 });
  }
  const record = body as Record<string, unknown>;
  const verdict = assessDateOfBirth(
    { year: record.year, month: record.month, day: record.day },
    calendarDateInTimeZone(new Date())
  );

  if (!verdict.ok && verdict.underage) {
    const age = await resolveAgeConfirmation(supabase, user);
    if (age.status === 'confirmed') return NextResponse.json({ saved: true });
    if (age.status === 'pending') {
      return NextResponse.json({ saved: false, pendingSql: true }, { status: 503 });
    }
    if (age.status === 'error') {
      return NextResponse.json({ error: 'Could not close the account. Try again.' }, { status: 500 });
    }

    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!serviceKey) {
      return NextResponse.json({ error: 'Could not close the account. Try again.' }, { status: 500 });
    }
    const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    try {
      await deleteUserAccount(admin as never, { id: user.id, email: user.email });
      await supabase.auth.signOut();
    } catch {
      return NextResponse.json({ error: 'Could not close the account. Try again.' }, { status: 500 });
    }
    return underageResponse();
  }

  if (!verdict.ok) {
    return NextResponse.json({ error: verdict.message }, { status: 400 });
  }

  const saved = await recordAgeConfirmation(supabase, user);
  if (saved === 'pending') {
    return NextResponse.json({ saved: false, pendingSql: true }, { status: 503 });
  }
  if (saved === 'error') {
    return NextResponse.json({ error: 'Could not save age confirmation.' }, { status: 500 });
  }

  return NextResponse.json({ saved: true });
}
