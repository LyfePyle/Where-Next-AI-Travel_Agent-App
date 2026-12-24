import { rememberCrossing, rememberLandmassLink, type LandCrossing, type LandPoint } from '@/lib/land-crossing';

const LAND_CROSSING_TIMEOUT_MS = 3000;

export async function ensureLandCrossings(points: Array<{ lat?: number | null; lng?: number | null }>): Promise<void> {
  const saved: LandPoint[] = [];
  for (const point of points) {
    if (typeof point.lat !== 'number' || typeof point.lng !== 'number') continue;
    if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) continue;
    saved.push({ lat: point.lat, lng: point.lng });
  }
  if (saved.length < 2) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LAND_CROSSING_TIMEOUT_MS);
  try {
    const res = await fetch('/api/geo/land-crossings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ points: saved }),
      signal: controller.signal,
    });
    if (!res.ok) return;
    const data = (await res.json().catch(() => null)) as {
      crossings?: Array<{ from: LandPoint; to: LandPoint; result: LandCrossing; connected?: boolean | null }>;
    } | null;
    for (const row of data?.crossings ?? []) {
      if (row?.from && row?.to && (row.result === 'land' || row.result === 'water' || row.result === 'unknown')) {
        rememberCrossing(row.from, row.to, row.result);
      }
      if (row?.from && row?.to && typeof row.connected === 'boolean') {
        rememberLandmassLink(row.from, row.to, row.connected);
      }
    }
  } catch {
    return;
  } finally {
    clearTimeout(timer);
  }
}
