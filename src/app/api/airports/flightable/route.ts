import { NextResponse } from 'next/server';
import { ensureFlightableCities } from '@/lib/flight-airports';

export const dynamic = 'force-dynamic';

/** Cached Travelpayouts city list, or the local hubs if that list cannot load. */
export async function GET() {
  const cities = await ensureFlightableCities();
  return NextResponse.json({ cities });
}
