import { NextRequest, NextResponse } from 'next/server';
import { planThing } from '@/lib/trip-things-api';
import { thingErrorResponse } from '@/lib/thing-route';

export async function POST(
  _: NextRequest,
  { params }: { params: Promise<{ id: string; thingId: string }> }
) {
  try {
    const { id, thingId } = await params;
    const thing = await planThing(id, thingId);
    return NextResponse.json({ thing });
  } catch (error) {
    return thingErrorResponse(error);
  }
}
