import { NextResponse } from 'next/server';

/**
 * Hotel search is disabled. This route used to invent hotels
 * ("Grand {city} Hotel") when Amadeus returned nothing.
 */
export function POST() {
  return NextResponse.json({ error: 'Not found' }, { status: 404 });
}

export function GET() {
  return NextResponse.json({ error: 'Not found' }, { status: 404 });
}
