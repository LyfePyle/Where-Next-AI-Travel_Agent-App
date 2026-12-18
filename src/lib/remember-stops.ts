import type { TripStop } from '@/types/trip';

/** Dates and nights the overview and the stop page must agree on. */
export function stopsFingerprint(list: TripStop[]): string {
  return list
    .map((stop) => `${stop.id}:${stop.nights ?? ''}:${stop.startDate ?? ''}:${stop.endDate ?? ''}`)
    .join('|');
}

function storageKey(tripId: string) {
  return `wn-stops:${tripId}`;
}

/** Keep the last saved stops so Back doesn't show a cached copy. */
export function rememberStops(tripId: string, stops: TripStop[]) {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(storageKey(tripId), JSON.stringify({ key: stopsFingerprint(stops), stops }));
  } catch {
    /* private mode or a full store */
  }
}

export function rememberedStops(tripId: string, serverKey: string): TripStop[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(storageKey(tripId));
    if (!raw) return null;
    const saved = JSON.parse(raw) as { key?: string; stops?: TripStop[] };
    if (!saved.key || !saved.stops?.length) return null;
    if (saved.key === serverKey) {
      sessionStorage.removeItem(storageKey(tripId));
      return null;
    }
    return saved.stops;
  } catch {
    return null;
  }
}

export function forgetStops(tripId: string) {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(storageKey(tripId));
  } catch {
    /* ignore */
  }
}
