import { NextRequest, NextResponse } from 'next/server';
import { nearestFlightableCode } from '@/lib/travelpayouts';

export const dynamic = 'force-dynamic';

/** Whether Aviasales can search this origin and destination. A null code hides the button. */
export async function GET(req: NextRequest) {
  const origin = req.nextUrl.searchParams.get('origin')?.trim() ?? '';
  const destination = req.nextUrl.searchParams.get('destination')?.trim() ?? '';
  const country = req.nextUrl.searchParams.get('country')?.trim() ?? '';
  if (!origin || !destination) {
    return NextResponse.json({ error: 'origin and destination are required' }, { status: 400 });
  }
  const [originCode, destinationCode] = await Promise.all([
    nearestFlightableCode(origin),
    nearestFlightableCode(destination, country),
  ]);
  return NextResponse.json({ origin: originCode, destination: destinationCode });
}
