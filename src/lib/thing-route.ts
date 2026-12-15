import { NextResponse } from 'next/server';
import { ThingError } from '@/lib/trip-things-api';

export function thingErrorResponse(error: unknown) {
  if (error instanceof ThingError) {
    return NextResponse.json(
      { error: error.message, limit: error.status === 429 },
      { status: error.status }
    );
  }
  console.error('things route failed:', error);
  return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
}
