/**
 * Even night split + drag-reconcile for Plan Trip / chip editor.
 * Remainder nights land on the first stops — a starting point, not a rule.
 */

import { isoAddDays, nightsBetween } from '@/lib/trip-stops';
import type { TripStop } from '@/types/trip';

/** 10 nights / 3 stops → [4, 3, 3]. Remainder goes to the earliest stops. */
export function evenSplitNights(totalNights: number, stopCount: number): number[] {
  if (stopCount <= 0) return [];
  const total = Math.max(0, Math.round(totalNights));
  if (stopCount === 1) return [total];
  const base = Math.floor(total / stopCount);
  const rem = total % stopCount;
  return Array.from({ length: stopCount }, (_, i) => base + (i < rem ? 1 : 0));
}

export function nightsOnStop(stop: TripStop): number {
  if (typeof stop.nights === 'number' && Number.isFinite(stop.nights) && stop.nights >= 0) {
    return Math.round(stop.nights);
  }
  if (stop.startDate && stop.endDate) {
    const fromDates = nightsBetween(stop.startDate, stop.endDate);
    if (fromDates > 0) return fromDates;
  }
  return 0;
}

export function nightsArray(stops: TripStop[]): number[] {
  return stops.map(nightsOnStop);
}

/**
 * Set per-stop nights (even split) without inventing calendar dates.
 * `totalNights` is nights slept, not calendar days.
 */
export function applyDurationNights(stops: TripStop[], totalNights: number): TripStop[] {
  return applyStopNights(stops, evenSplitNights(totalNights, stops.length), '');
}

/**
 * A dateless "how many days?" answer. The plan already adds the morning you
 * leave, so 3 days is 2 nights and 1 day is a day trip with no overnight.
 */
export function applyTypedTripDays(stops: TripStop[], totalDays: number): TripStop[] {
  const days = Math.max(1, Math.round(totalDays));
  return applyDurationNights(stops, days - 1);
}

export function applyStopNights(
  stops: TripStop[],
  nights: number[],
  tripStart: string
): TripStop[] {
  let cursor = tripStart;
  return stops.map((stop, i) => {
    const n = Math.max(0, Math.round(nights[i] ?? 0));
    const startDate = tripStart ? cursor : stop.startDate;
    const endDate = tripStart ? isoAddDays(cursor, n) : stop.endDate;
    if (tripStart) cursor = endDate;
    return { ...stop, nights: n, startDate, endDate, order: i };
  });
}

export function moveNightBetweenStops(
  stops: TripStop[],
  fromStopId: string,
  toStopId: string,
  tripStart: string
): TripStop[] {
  if (fromStopId === toStopId) return stops;
  const fromIdx = stops.findIndex((s) => s.id === fromStopId);
  const toIdx = stops.findIndex((s) => s.id === toStopId);
  if (fromIdx < 0 || toIdx < 0) return stops;

  const nights = nightsArray(stops);
  if (nights[fromIdx] <= 0) return stops;
  nights[fromIdx] -= 1;
  nights[toIdx] += 1;
  return applyStopNights(stops, nights, tripStart);
}

function addNightsRoundRobin(nights: number[], extra: number): number[] {
  const next = nights.slice();
  if (next.length === 0 || extra <= 0) return next;
  for (let k = 0; k < extra; k++) {
    next[k % next.length] += 1;
  }
  return next;
}

function removeNightsFromEnd(nights: number[], extra: number): number[] {
  const next = nights.slice();
  let left = extra;
  let guard = 0;
  while (left > 0 && next.some((n) => n > 0) && guard < 10_000) {
    for (let i = next.length - 1; i >= 0 && left > 0; i--) {
      if (next[i] > 0) {
        next[i] -= 1;
        left -= 1;
      }
    }
    guard += 1;
  }
  return next;
}

function sameIdSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(b);
  return a.every((id) => set.has(id));
}

function matchTotal(nights: number[], totalNights: number): number[] {
  const total = Math.max(0, Math.round(totalNights));
  const sum = nights.reduce((a, b) => a + b, 0);
  if (sum < total) return addNightsRoundRobin(nights, total - sum);
  if (sum > total) return removeNightsFromEnd(nights, sum - total);
  return nights;
}

/**
 * Add or remove one night on a stop.
 * Extend shifts every later stop and the trip end.
 * Keep holds the end date by giving that night to, or taking it from, another stop.
 * Returns null when the change would drop a stop below one night.
 */
export function adjustStopNights(
  stops: TripStop[],
  stopId: string,
  delta: 1 | -1,
  choice: { mode: 'extend' } | { mode: 'keep'; otherStopId: string },
  tripStart: string
): TripStop[] | null {
  const index = stops.findIndex((stop) => stop.id === stopId);
  if (index < 0) return null;
  const nights = nightsArray(stops);
  const next = nights[index] + delta;
  if (next < 1) return null;

  if (choice.mode === 'extend') {
    nights[index] = next;
    return applyStopNights(stops, nights, tripStart);
  }

  const other = stops.findIndex((stop) => stop.id === choice.otherStopId);
  if (other < 0 || other === index) return null;
  const balanced = nights[other] - delta;
  if (balanced < 1) return null;
  nights[index] = next;
  nights[other] = balanced;
  return applyStopNights(stops, nights, tripStart);
}

export type NightGift = { stopId: string; nights: number };

/**
 * How to keep the trip the same length when one stop gains or loses nights.
 * A positive delta takes nights from other stops. A negative delta gives nights away.
 * Later stops are used first. Returns null when other stops cannot spare the nights,
 * or when this is the only stop.
 */
export function planKeptNights(
  stops: TripStop[],
  stopId: string,
  delta: number
): NightGift[] | null {
  const index = stops.findIndex((stop) => stop.id === stopId);
  if (index < 0 || delta === 0) return null;
  const others = [...stops.slice(index + 1), ...stops.slice(0, index).reverse()];
  if (others.length === 0) return null;
  const amount = Math.abs(delta);
  if (delta < 0) return [{ stopId: others[0].id, nights: amount }];

  const gifts: NightGift[] = [];
  let left = amount;
  for (const stop of others) {
    const spare = Math.max(0, nightsOnStop(stop) - 1);
    if (spare <= 0) continue;
    const take = Math.min(spare, left);
    gifts.push({ stopId: stop.id, nights: take });
    left -= take;
    if (left === 0) return gifts;
  }
  return null;
}

/**
 * Set one stop to an exact night count.
 * Extend moves the days after it and the trip end.
 * Keep holds the end date by moving those nights to or from other stops.
 */
export function applyPendingNights(
  stops: TripStop[],
  stopId: string,
  targetNights: number,
  choice: { mode: 'extend' } | { mode: 'keep'; gifts: NightGift[] },
  tripStart: string
): TripStop[] | null {
  const index = stops.findIndex((stop) => stop.id === stopId);
  if (index < 0) return null;
  const target = Math.round(targetNights);
  if (target < 1) return null;
  const current = nightsArray(stops);
  const delta = target - current[index];
  if (delta === 0) return applyStopNights(stops, current, tripStart);

  const nights = current.slice();
  nights[index] = target;
  if (choice.mode === 'extend') return applyStopNights(stops, nights, tripStart);

  let moved = 0;
  for (const gift of choice.gifts) {
    const other = stops.findIndex((stop) => stop.id === gift.stopId);
    const give = Math.round(gift.nights);
    if (other < 0 || other === index || give < 0) return null;
    moved += give;
    nights[other] = delta > 0 ? current[other] - give : current[other] + give;
    if (nights[other] < 1) return null;
  }
  if (moved !== Math.abs(delta)) return null;
  return applyStopNights(stops, nights, tripStart);
}

/** Drop a stop and shift the later dates earlier. */
export function removeStopShorten(
  stops: TripStop[],
  stopId: string,
  tripStart: string
): TripStop[] | null {
  if (stops.length < 2) return null;
  const next = stops.filter((stop) => stop.id !== stopId);
  if (next.length === stops.length) return null;
  return applyStopNights(next, nightsArray(next), tripStart);
}

/** Drop a stop and give its nights to the stops that remain, so the end date stays. */
export function removeStopKeepEnd(
  stops: TripStop[],
  stopId: string,
  gifts: NightGift[],
  tripStart: string
): TripStop[] | null {
  if (stops.length < 2) return null;
  const removed = stops.find((stop) => stop.id === stopId);
  if (!removed) return null;
  const released = nightsOnStop(removed);
  const nights = nightsArray(stops.filter((stop) => stop.id !== stopId));
  const remaining = stops.filter((stop) => stop.id !== stopId);
  let moved = 0;
  for (const gift of gifts) {
    const other = remaining.findIndex((stop) => stop.id === gift.stopId);
    const give = Math.round(gift.nights);
    if (other < 0 || give < 0) return null;
    moved += give;
    nights[other] += give;
  }
  if (moved !== released) return null;
  return applyStopNights(remaining, nights, tripStart);
}

export function nightsFingerprint(stops: TripStop[]): string {
  return stops.map((s) => `${s.id}:${nightsOnStop(s)}:${s.startDate}:${s.endDate}`).join('|');
}

/**
 * Re-apply nights when trip length or the stop list changes.
 * Unedited trips re-even-split. After the user drags, keep their distribution
 * and only place newly added/removed nights (or a length delta).
 */
export function reconcileStopNights(opts: {
  stops: TripStop[];
  prevIds: string[];
  prevNights: number[];
  totalNights: number;
  userAdjusted: boolean;
  tripStart: string;
}): TripStop[] {
  const { stops, prevIds, prevNights, totalNights, userAdjusted, tripStart } = opts;
  if (stops.length === 0) return [];

  const ids = stops.map((s) => s.id);
  const prevById = new Map(prevIds.map((id, i) => [id, prevNights[i] ?? 0]));
  const currentIds = new Set(ids);
  const firstRun = prevIds.length === 0;
  const prevSum = prevNights.reduce((a, b) => a + b, 0);
  const totalChanged = !firstRun && prevSum !== Math.max(0, Math.round(totalNights));
  const membershipChanged = !firstRun && !sameIdSet(ids, prevIds);

  if (!userAdjusted && (firstRun || membershipChanged || totalChanged)) {
    if (firstRun) {
      const existing = nightsArray(stops);
      const sum = existing.reduce((total, nights) => total + nights, 0);
      if (sum === Math.round(totalNights) && existing.every((nights) => nights > 0)) {
        return applyStopNights(stops, existing, tripStart);
      }
    }
    return applyStopNights(stops, evenSplitNights(totalNights, stops.length), tripStart);
  }

  const preserved = ids.map((id) => prevById.get(id) ?? 0);
  let freed = 0;
  for (let i = 0; i < prevIds.length; i++) {
    if (!currentIds.has(prevIds[i])) freed += prevNights[i] ?? 0;
  }

  return applyStopNights(
    stops,
    matchTotal(addNightsRoundRobin(preserved, freed), totalNights),
    tripStart
  );
}
