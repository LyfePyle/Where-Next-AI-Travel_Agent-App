import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import {
  hotelLink,
  flightLink,
  tourLink,
  experienceLink,
  carLink,
  insuranceLink,
  linkForBookPartner,
  type AffiliateType,
} from '@/lib/affiliates';
import { cjTrackedClick } from '@/lib/cj';
import { resolveBookableDestination } from '@/lib/bookable-place';
import { ensureFlightableCities, resolveAirportCode } from '@/lib/flight-airports';
import { airaloLink, aviasalesTrackedLink, DEFAULT_FLIGHT_ORIGIN } from '@/lib/travelpayouts';
import {
  clipClickText,
  isValidTripId,
  normalizePartner,
  toItemType,
} from '@/lib/affiliate-clicks';

export const dynamic = 'force-dynamic';

function cjClickSid(url: string, tripId: string | null, page: string | null): string {
  try {
    const host = new URL(url).hostname;
    if (host !== 'www.jdoqocy.com' && host !== 'jdoqocy.com') return url;
  } catch {
    return url;
  }
  return cjTrackedClick(url, tripId || page || 'where-next');
}

async function logClick(params: {
  tripId: string | null;
  itemType: ReturnType<typeof toItemType>;
  partner: string;
  url: string;
  tripType: string | null;
  page: string | null;
  destination: string | null;
}) {
  if (!params.itemType) return;
  try {
    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          get: (n) => cookieStore.get(n)?.value,
          set: () => {},
          remove: () => {},
        },
      }
    );
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { error } = await supabase.from('affiliate_clicks').insert({
      user_id: user?.id ?? null,
      trip_id: params.tripId,
      item_type: params.itemType,
      partner: normalizePartner(params.partner),
      url: params.url,
      trip_type: params.tripType,
      page: params.page,
      destination: params.destination,
    });
    if (error) {
      console.error('affiliate click log failed:', error.message, error.code);
    }
  } catch (err) {
    console.error('affiliate click log error:', err);
  }
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const type = sp.get('type') as AffiliateType | null;
  const destination = sp.get('destination') ?? '';
  const startDate = sp.get('startDate') ?? '';
  const endDateParam = sp.get('endDate') ?? '';
  const endDate = type === 'flights' ? endDateParam : endDateParam || startDate;
  const adults = parseInt(sp.get('adults') ?? '2', 10);
  const children = parseInt(sp.get('kids') ?? '0', 10);
  const origin = sp.get('origin') ?? DEFAULT_FLIGHT_ORIGIN;
  const tripIdRaw = sp.get('tripId');
  const tripId = isValidTripId(tripIdRaw) ? tripIdRaw : null;
  const tripType = clipClickText(sp.get('tripType'), 40);
  const page = clipClickText(sp.get('page'), 200);
  const destinationStored = clipClickText(destination, 200);
  const flightTrip = clipClickText(sp.get('flightTrip'), 20);
  const returnFrom = clipClickText(sp.get('returnFrom'), 80);

  if (!type || (!destination && type !== 'flights')) {
    return NextResponse.json({ error: 'type and destination are required' }, { status: 400 });
  }

  const requestedPartner = sp.get('partner')?.trim().toLowerCase() ?? '';
  const country = sp.get('country') ?? '';

  let link;
  if (type === 'esim') {
    if (requestedPartner && requestedPartner !== 'airalo') {
      return NextResponse.json({ error: 'unknown partner' }, { status: 400 });
    }
    link = airaloLink(destination);
  } else if (type === 'flights') {
    await ensureFlightableCities();
    const fromCode = (await resolveAirportCode(origin)) || (/^[A-Za-z]{3}$/.test(origin) ? origin.toUpperCase() : '');
    const toCode =
      (await resolveAirportCode(destination, country)) ||
      (/^[A-Za-z]{3}$/.test(destination) ? destination.toUpperCase() : '');
    const leaveCode = returnFrom
      ? (await resolveAirportCode(returnFrom)) || (/^[A-Za-z]{3}$/.test(returnFrom) ? returnFrom.toUpperCase() : '')
      : '';
    const oneWay = flightTrip === 'oneway' || !endDate || endDate === startDate;
    const returnDate = oneWay ? '' : endDate;
    const openJawFrom = !oneWay && (flightTrip === 'openjaw' || Boolean(leaveCode)) ? leaveCode : '';
    if (requestedPartner === 'aviasales') {
      link = await aviasalesTrackedLink({
        origin: fromCode,
        destination: toCode,
        country,
        startDate,
        endDate: returnDate,
        adults,
        leaveFrom: openJawFrom,
        flightTrip: oneWay ? 'oneway' : openJawFrom ? 'openjaw' : flightTrip || 'roundtrip',
      });
    } else if (requestedPartner) {
      link = undefined;
    } else {
      link = flightLink(fromCode, toCode, startDate, returnDate, adults, openJawFrom || undefined);
    }
  } else {
    const bookable = await resolveBookableDestination(destination);
    if (requestedPartner) {
      const specific = linkForBookPartner(requestedPartner, {
        type,
        destination: bookable,
        startDate,
        endDate,
        adults,
        children: Number.isFinite(children) ? children : 0,
        origin,
      });
      link = specific ?? undefined;
    } else {
      switch (type) {
        case 'hotels':
          link = hotelLink(bookable, startDate, endDate, adults);
          break;
        case 'flights':
          link = flightLink(origin, bookable, startDate, endDate, adults);
          break;
        case 'tours':
          link = tourLink(bookable);
          break;
        case 'experiences':
          link = experienceLink(bookable);
          break;
        case 'cars':
          link = carLink(bookable, startDate, endDate);
          break;
        case 'insurance':
          link = insuranceLink(bookable, startDate, endDate);
          break;
        default:
          return NextResponse.json({ error: 'unknown type' }, { status: 400 });
      }
    }
  }

  if (!link) {
    return NextResponse.json({ error: 'unknown partner' }, { status: 400 });
  }

  const partnerUrl = cjClickSid(link.url, tripId, page);

  // A failed log must not stop the partner redirect.
  await logClick({
    tripId,
    itemType: toItemType(type),
    partner: link.partner,
    url: partnerUrl,
    tripType,
    page,
    destination: destinationStored,
  });

  return NextResponse.redirect(partnerUrl);
}
