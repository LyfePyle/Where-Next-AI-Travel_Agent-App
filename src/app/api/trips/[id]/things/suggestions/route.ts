import { NextRequest, NextResponse } from 'next/server';
import { showSuggestions } from '@/lib/trip-things-api';
import { thingErrorResponse } from '@/lib/thing-route';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const stopId = typeof body.stopId === 'string' ? body.stopId : '';
    return NextResponse.json(await showSuggestions(id, stopId));
  } catch (error) {
    return thingErrorResponse(error);
  }
}
