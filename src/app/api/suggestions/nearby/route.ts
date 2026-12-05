import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import OpenAI from 'openai';
import { parseNearbyPlaces } from '@/lib/nearby-places';
import {
  nextSuggestionChatCount,
  readSuggestionChatCount,
  SUGGESTION_CHAT_COUNT_COOKIE,
} from '@/lib/suggestion-chat';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const cookieStore = await cookies();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let userId: string | null = null;
  if (supabaseUrl && supabaseAnonKey) {
    try {
      const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
        cookies: {
          get: (name) => cookieStore.get(name)?.value,
          set: () => {},
          remove: () => {},
        },
      });
      const auth = supabase.auth.getUser();
      const timedOut = new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500));
      const raced = await Promise.race([auth, timedOut]);
      if (raced && 'data' in raced) userId = raced.data.user?.id ?? null;
    } catch {
      userId = null;
    }
  }

  const previous = readSuggestionChatCount(
    cookieStore.get(SUGGESTION_CHAT_COUNT_COOKIE)?.value
  );
  const gate = nextSuggestionChatCount({
    previous: previous.n,
    previousUserId: previous.userId,
    userId,
  });
  if (!gate.allowed) {
    return NextResponse.json(
      {
        error: userId
          ? 'Chat limit reached for this visit.'
          : 'Sign in to keep planning. Free visitors get 5 messages.',
        signIn: !userId,
      },
      { status: 429 }
    );
  }

  const body = (await req.json().catch(() => null)) as {
    region?: string;
    country?: string;
    anchor?: string;
    existingPlaces?: string[];
    adults?: number;
    kids?: number;
    vibes?: string[];
    budgetAmount?: number;
    tripDuration?: number;
  } | null;

  const region = (body?.region || body?.country || '').trim();
  const anchor = (body?.anchor || '').trim();
  if (!region && !anchor) {
    return NextResponse.json({ error: 'A region or place is required' }, { status: 400 });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: 'Nearby places are not configured' }, { status: 503 });
  }

  const existing = Array.isArray(body?.existingPlaces)
    ? body.existingPlaces.map((p) => String(p).trim()).filter(Boolean)
    : [];

  const openai = new OpenAI({ apiKey });
  let content = '{}';
  try {
    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      temperature: 0.4,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: [
            'You suggest extra stops for one trip in the same travel region.',
            'Return JSON only: {"places":[{"name":"","country":"","reason":"short"}]}',
            'Nearby means a traveler would reasonably fly to this area and visit these places on one trip.',
            'Not limited to the same country. French Polynesia → Bora Bora, Moorea, Taha\'a.',
            'Maldives → other atolls. Florence → Tuscany towns.',
            'Do not suggest places on another continent or that need a long-haul extra flight.',
            'Give 4-6 places. Skip names already listed. reason is one short clause.',
          ].join(' '),
        },
        {
          role: 'user',
          content: JSON.stringify({
            region,
            anchor,
            alreadyListed: existing,
            adults: body?.adults ?? 2,
            kids: body?.kids ?? 0,
            vibes: body?.vibes ?? [],
            budgetAmount: body?.budgetAmount ?? null,
            tripDuration: body?.tripDuration ?? null,
          }),
        },
      ],
    });
    content = completion.choices[0]?.message?.content || '{}';
  } catch {
    return NextResponse.json({ error: 'Could not load nearby places.' }, { status: 502 });
  }

  let parsed: unknown = {};
  try {
    parsed = JSON.parse(content);
  } catch {
    parsed = {};
  }
  const places = parseNearbyPlaces(parsed, existing);
  const response = NextResponse.json({ places });
  response.cookies.set(
    SUGGESTION_CHAT_COUNT_COOKIE,
    JSON.stringify({ n: gate.count, userId }),
    { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 }
  );
  return response;
}
