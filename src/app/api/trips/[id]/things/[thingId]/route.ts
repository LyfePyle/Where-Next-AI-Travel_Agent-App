import { NextRequest, NextResponse } from 'next/server';
import { removeThing, updateThing } from '@/lib/trip-things-api';
import { thingErrorResponse } from '@/lib/thing-route';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; thingId: string }> }
) {
  try {
    const { id, thingId } = await params;
    const body = await request.json();
    const thing = await updateThing(id, thingId, {
      title: typeof body.title === 'string' ? body.title : undefined,
      done: typeof body.done === 'boolean' ? body.done : undefined,
    });
    return NextResponse.json({ thing });
  } catch (error) {
    return thingErrorResponse(error);
  }
}

export async function DELETE(
  _: NextRequest,
  { params }: { params: Promise<{ id: string; thingId: string }> }
) {
  try {
    const { id, thingId } = await params;
    await removeThing(id, thingId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return thingErrorResponse(error);
  }
}
