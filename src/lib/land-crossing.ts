/**
 * Land or water between two saved points.
 * The polygon lookup runs on the server. The trip page asks the server, then
 * uses the answer. If the answer is missing, the live-site mode stays.
 */

import type { LandCrossing, LandPoint } from '@/lib/landmass';

export type { LandCrossing, LandPoint };

type Computer = (from: LandPoint | null, to: LandPoint | null) => LandCrossing;
type LinkComputer = (from: LandPoint | null, to: LandPoint | null) => boolean | null;

const cache = new Map<string, LandCrossing>();
const linkCache = new Map<string, boolean>();
let computer: Computer | null = null;
let linkComputer: LinkComputer | null = null;

function keyOf(from: LandPoint, to: LandPoint): string {
  const a = `${from.lat.toFixed(4)},${from.lng.toFixed(4)}`;
  const b = `${to.lat.toFixed(4)},${to.lng.toFixed(4)}`;
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function setCrossingComputer(next: Computer | null) {
  computer = next;
}

export function setLandmassLinkComputer(next: LinkComputer | null) {
  linkComputer = next;
}

export function rememberCrossing(from: LandPoint, to: LandPoint, result: LandCrossing) {
  cache.set(keyOf(from, to), result);
}

export function rememberLandmassLink(from: LandPoint, to: LandPoint, connected: boolean) {
  linkCache.set(keyOf(from, to), connected);
}

/** True when both points share a landmass or a fixed link. Null when unknown. */
export function landmassesConnected(from: LandPoint | null, to: LandPoint | null): boolean | null {
  if (
    !from ||
    !to ||
    !Number.isFinite(from.lat) ||
    !Number.isFinite(from.lng) ||
    !Number.isFinite(to.lat) ||
    !Number.isFinite(to.lng)
  ) {
    return null;
  }
  const cached = linkCache.get(keyOf(from, to));
  if (cached != null) return cached;
  if (linkComputer) {
    const result = linkComputer(from, to);
    if (result != null) linkCache.set(keyOf(from, to), result);
    return result;
  }
  return null;
}

export function crossingBetween(from: LandPoint | null, to: LandPoint | null): LandCrossing {
  if (
    !from ||
    !to ||
    !Number.isFinite(from.lat) ||
    !Number.isFinite(from.lng) ||
    !Number.isFinite(to.lat) ||
    !Number.isFinite(to.lng)
  ) {
    return 'unknown';
  }
  const cached = cache.get(keyOf(from, to));
  if (cached) return cached;
  if (computer) {
    const result = computer(from, to);
    cache.set(keyOf(from, to), result);
    return result;
  }
  return 'unknown';
}

export function crossingPairs(points: LandPoint[]): Array<{ from: LandPoint; to: LandPoint }> {
  const pairs: Array<{ from: LandPoint; to: LandPoint }> = [];
  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      pairs.push({ from: points[i], to: points[j] });
    }
  }
  return pairs;
}
