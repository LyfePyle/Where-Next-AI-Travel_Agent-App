import { NextRequest, NextResponse } from 'next/server';
import { isMissingAgeColumn, resolveAgeConfirmation } from '@/lib/age-confirmation';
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
  const supabase = await supabaseFromCookies();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });

  const body = await req.json().catch(() => null);
  if (!body || body.confirmed !== true) {
    return NextResponse.json({ error: 'Confirm you are 18 or older.' }, { status: 400 });
  }

  const confirmedAt = new Date().toISOString();
  const { data: existing, error: readError } = await supabase
    .from('profiles')
    .select('id, age_confirmed_at')
    .eq('id', user.id)
    .maybeSingle();

  if (isMissingAgeColumn(readError)) {
    return NextResponse.json({ saved: false, pendingSql: true }, { status: 503 });
  }
  if (readError) {
    return NextResponse.json({ error: 'Could not save age confirmation.' }, { status: 500 });
  }
  if (existing?.age_confirmed_at) {
    return NextResponse.json({ saved: true, age_confirmed_at: existing.age_confirmed_at });
  }

  const write = existing
    ? await supabase.from('profiles').update({ age_confirmed_at: confirmedAt }).eq('id', user.id)
    : await supabase.from('profiles').insert({
        id: user.id,
        email: user.email,
        age_confirmed_at: confirmedAt,
      });

  if (isMissingAgeColumn(write.error)) {
    return NextResponse.json({ saved: false, pendingSql: true }, { status: 503 });
  }
  if (write.error) {
    return NextResponse.json({ error: 'Could not save age confirmation.' }, { status: 500 });
  }

  return NextResponse.json({ saved: true, age_confirmed_at: confirmedAt });
}
