import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import OpenAI from 'openai';
import { parseNearbyPlaces } from '@/lib/nearby-places';
import {
  CITY_CALLS_COOKIE,
  CITY_LIMIT_MESSAGE,
  nextCityCalls,
  readCityCalls,
} from '@/lib/city-board';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const cookieStore = await cookies();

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
    additionalDetails?: string | null;
    searchKey?: string;
    count?: number;
  } | null;

  const searchKey = (body?.searchKey || body?.region || 'search').slice(0, 200);
  const used = readCityCalls(cookieStore.get(CITY_CALLS_COOKIE)?.value, searchKey);
  const gate = nextCityCalls(used);
  if (!gate.allowed) {
    return NextResponse.json(
      { error: CITY_LIMIT_MESSAGE, callsUsed: used, limit: true },
      { status: 429 }
    );
  }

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
  const count = Math.min(6, Math.max(1, Math.round(Number(body?.count) || 3)));
  const details = (body?.additionalDetails || '').trim();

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
            'You suggest extra cities for one trip in the same country or region.',
            'Return JSON only: {"places":[{"name":"","country":"","reason":""}]}',
            `Return exactly ${count} places.`,
            'Never repeat a name in alreadyListed, including different spellings of the same place.',
            'Stay in the same country when a country is given. Thailand stays in Thailand.',
            'A traveler should be able to visit these places on one trip, without a new long-haul flight.',
            'Follow the traveler notes. If they want fewer tourists, pick quieter towns and islands, not the busiest resorts.',
            'reason is one short line that reflects those notes, such as "quieter than Phuket".',
            'name is only the place, such as "Koh Yao Noi" or "Chiang Mai". Never put a title or description in the name.',
          ].join(' '),
        },
        {
          role: 'user',
          content: JSON.stringify({
            region,
            anchor,
            alreadyListed: existing,
            howMany: count,
            notes: details || null,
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
    return NextResponse.json({ error: 'Could not load more places.' }, { status: 502 });
  }

  let parsed: unknown = {};
  try {
    parsed = JSON.parse(content);
  } catch {
    parsed = {};
  }
  const places = parseNearbyPlaces(parsed, existing, count);
  const response = NextResponse.json({ places, callsUsed: gate.count });
  response.cookies.set(CITY_CALLS_COOKIE, JSON.stringify({ key: searchKey, n: gate.count }), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 6,
  });
  return response;
}
