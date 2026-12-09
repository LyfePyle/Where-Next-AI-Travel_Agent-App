import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { isMissingFeedbackTable, parseFeedbackBody } from '@/lib/feedback';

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

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ saved: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = parseFeedbackBody(body);
  if (!parsed.ok) {
    return NextResponse.json({ saved: false, error: parsed.error }, { status: 400 });
  }

  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { message, rating, pageUrl, screenWidth, screenHeight } = parsed.value;
  const { error } = await supabase.from('feedback').insert({
    message,
    rating,
    page_url: pageUrl || null,
    screen_width: screenWidth,
    screen_height: screenHeight,
    user_id: user?.id ?? null,
    email: user?.email ?? null,
  });

  if (error) {
    if (isMissingFeedbackTable(error)) {
      return NextResponse.json({ saved: false, pendingSql: true }, { status: 503 });
    }
    return NextResponse.json(
      { saved: false, error: error.message?.trim() || 'Could not save feedback' },
      { status: 500 }
    );
  }

  return NextResponse.json({ saved: true });
}
