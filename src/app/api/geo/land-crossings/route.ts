import { NextRequest, NextResponse } from 'next/server';
import '@/lib/land-crossing-server';
import { crossingBetween, landmassesConnected, type LandPoint } from '@/lib/land-crossing';

function readPoint(value: unknown): LandPoint | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as { lat?: unknown; lng?: unknown };
  if (typeof row.lat !== 'number' || typeof row.lng !== 'number') return null;
  if (!Number.isFinite(row.lat) || !Number.isFinite(row.lng)) return null;
  return { lat: row.lat, lng: row.lng };
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { points?: unknown } | null;
  const points = Array.isArray(body?.points) ? body.points.map(readPoint).filter((point): point is LandPoint => Boolean(point)) : [];
  if (points.length < 2 || points.length > 24) {
    return NextResponse.json({ error: 'Need 2 to 24 saved points.' }, { status: 400 });
  }
  const crossings: Array<{ from: LandPoint; to: LandPoint; result: string; connected: boolean | null }> = [];
  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      crossings.push({
        from: points[i],
        to: points[j],
        result: crossingBetween(points[i], points[j]),
        connected: landmassesConnected(points[i], points[j]),
      });
    }
  }
  return NextResponse.json({ crossings });
}
