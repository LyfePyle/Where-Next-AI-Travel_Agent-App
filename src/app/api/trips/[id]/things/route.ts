import { NextRequest, NextResponse } from 'next/server';
import { addThing, loadThings } from '@/lib/trip-things-api';
import { thingErrorResponse } from '@/lib/thing-route';

export async function GET(
  _: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    return NextResponse.json(await loadThings(id));
  } catch (error) {
    return thingErrorResponse(error);
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const thing = await addThing(id, {
      stopId: typeof body.stopId === 'string' ? body.stopId : '',
      title: typeof body.title === 'string' ? body.title : '',
      source: typeof body.source === 'string' ? body.source : 'custom',
      bookAhead: body.bookAhead === true,
    });
    return NextResponse.json({ thing });
  } catch (error) {
    return thingErrorResponse(error);
  }
}
