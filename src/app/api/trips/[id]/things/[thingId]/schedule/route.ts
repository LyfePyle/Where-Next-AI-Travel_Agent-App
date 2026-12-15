import { NextRequest, NextResponse } from 'next/server';
import { scheduleThing } from '@/lib/trip-things-api';
import { thingErrorResponse } from '@/lib/thing-route';
import type { TimeOfDay } from '@/types/itinerary';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; thingId: string }> }
) {
  try {
    const { id, thingId } = await params;
    const body = await request.json();
    const time = body.timeOfDay;
    const timeOfDay: TimeOfDay =
      time === 'morning' || time === 'afternoon' || time === 'evening' ? time : 'afternoon';
    const thing = await scheduleThing(id, thingId, {
      dayId: typeof body.dayId === 'string' ? body.dayId : '',
      timeOfDay,
    });
    return NextResponse.json({ thing });
  } catch (error) {
    return thingErrorResponse(error);
  }
}
