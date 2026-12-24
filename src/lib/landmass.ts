/**
 * Which landmass a saved stop sits on, from Natural Earth 50m land polygons.
 * Used on the server and in tests. A point on no polygon is a small island.
 */

import land from '@/data/ne-50m-land.json';
import { distanceKm } from '@/lib/geocode-place';

export type LandCrossing = 'land' | 'water' | 'unknown';

type Ring = number[][];

interface LandPoly {
  id: string;
  rings: Ring[];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface LandPoint {
  lat: number;
  lng: number;
}

/** Coastal city centres can sit a few km off the 50m shoreline. Nearby islands stay islands. */
const SNAP_KM = 7;
/** 50m coastlines clip some land routes by about 50 km. Real sea gaps are longer. */
const COAST_GAP_KM = 60;
const SAMPLE_KM = 8;

const polys: LandPoly[] = [];

function addPoly(id: string, rings: Ring[]) {
  if (!rings[0]?.length) return;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of rings[0]) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  polys.push({ id, rings, minX, minY, maxX, maxY });
}

function loadPolys() {
  if (polys.length) return;
  const features = (land as { features?: Array<{ geometry?: { type?: string; coordinates?: unknown } }> }).features ?? [];
  features.forEach((feature, index) => {
    const geometry = feature.geometry;
    if (!geometry?.coordinates) return;
    if (geometry.type === 'Polygon') {
      addPoly(`ne:${index}`, geometry.coordinates as Ring[]);
      return;
    }
    if (geometry.type === 'MultiPolygon') {
      (geometry.coordinates as Ring[][]).forEach((rings, part) => {
        addPoly(`ne:${index}:${part}`, rings);
      });
    }
  });
}

function pointInRing(lng: number, lat: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const crosses = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

function pointInPoly(lng: number, lat: number, poly: LandPoly): boolean {
  if (lng < poly.minX || lng > poly.maxX || lat < poly.minY || lat > poly.maxY) return false;
  if (!pointInRing(lng, lat, poly.rings[0])) return false;
  for (let h = 1; h < poly.rings.length; h += 1) {
    if (pointInRing(lng, lat, poly.rings[h])) return false;
  }
  return true;
}

function polygonAt(lat: number, lng: number): LandPoly | null {
  loadPolys();
  for (const poly of polys) {
    if (pointInPoly(lng, lat, poly)) return poly;
  }
  return null;
}

function pointToSegmentKm(lat: number, lng: number, a: number[], b: number[]): number {
  const [lng1, lat1] = a;
  const [lng2, lat2] = b;
  const dx = lng2 - lng1;
  const dy = lat2 - lat1;
  const len2 = dx * dx + dy * dy;
  let t = 0;
  if (len2 > 0) t = Math.max(0, Math.min(1, ((lng - lng1) * dx + (lat - lat1) * dy) / len2));
  return distanceKm({ lat, lon: lng }, { lat: lat1 + t * dy, lon: lng1 + t * dx });
}

/** Distance to the shoreline. 50m vertices can sit far apart on a straight coast. */
function nearestEdgeKm(lat: number, lng: number, poly: LandPoly): number {
  const ring = poly.rings[0];
  let best = Infinity;
  const pad = 0.2;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [lng1, lat1] = ring[j];
    const [lng2, lat2] = ring[i];
    if (
      lng < Math.min(lng1, lng2) - pad ||
      lng > Math.max(lng1, lng2) + pad ||
      lat < Math.min(lat1, lat2) - pad ||
      lat > Math.max(lat1, lat2) + pad
    ) {
      continue;
    }
    const km = pointToSegmentKm(lat, lng, ring[j], ring[i]);
    if (km < best) best = km;
  }
  return best;
}

/** Landmass id, or a unique small-island id when the point is on no polygon. */
export function landmassId(lat: number, lng: number): string {
  loadPolys();
  const hit = polygonAt(lat, lng);
  if (hit) {
    joinTouchingLand();
    return findRoot(hit.id);
  }
  let best: LandPoly | null = null;
  let bestKm = SNAP_KM;
  const pad = 0.4;
  for (const poly of polys) {
    if (lng < poly.minX - pad || lng > poly.maxX + pad || lat < poly.minY - pad || lat > poly.maxY + pad) continue;
    const km = nearestEdgeKm(lat, lng, poly);
    if (km < bestKm) {
      bestKm = km;
      best = poly;
    }
  }
  if (best) {
    joinTouchingLand();
    return findRoot(best.id);
  }
  return `island:${lat.toFixed(3)},${lng.toFixed(3)}`;
}

function onAnyLand(lat: number, lng: number): boolean {
  return polygonAt(lat, lng) != null;
}

/** Fixed links between landmasses, not cities. Reference points only name the landmass. */
const LINK_POINTS: Array<[LandPoint, LandPoint]> = [
  [{ lat: 51.1279, lng: 1.3134 }, { lat: 50.9513, lng: 1.8587 }], // Channel Tunnel
  [{ lat: 55.6761, lng: 12.5683 }, { lat: 55.605, lng: 13.0038 }], // Øresund
  [{ lat: 55.6761, lng: 12.5683 }, { lat: 55.3959, lng: 10.3883 }], // Danish bridges, Zealand–Funen
  [{ lat: 55.3959, lng: 10.3883 }, { lat: 56.1629, lng: 10.2039 }], // Funen–Jutland
  [{ lat: 35.6762, lng: 139.6503 }, { lat: 43.0618, lng: 141.3545 }], // Honshu–Hokkaido
  [{ lat: 35.6762, lng: 139.6503 }, { lat: 33.5904, lng: 130.4017 }], // Honshu–Kyushu
  [{ lat: 35.6762, lng: 139.6503 }, { lat: 34.3401, lng: 134.0434 }], // Honshu–Shikoku
  [{ lat: 1.3521, lng: 103.8198 }, { lat: 1.4927, lng: 103.7414 }], // Singapore–Malaysia
  [{ lat: 38.1113, lng: 15.6473 }, { lat: 38.1938, lng: 15.554 }], // mainland Italy–Sicily
  [{ lat: 57.4125, lng: -6.1942 }, { lat: 57.4778, lng: -4.2247 }], // Skye to mainland Scotland
  [{ lat: 46.2382, lng: -63.1311 }, { lat: 44.6488, lng: -63.5752 }], // Prince Edward Island to Nova Scotia
  [{ lat: 8.196, lng: 98.296 }, { lat: 8.167, lng: 98.34 }], // Phuket bridge
];

/** Same landmass, or a fixed link. This does not look at the path between the points. */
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
  return linked(landmassId(from.lat, from.lng), landmassId(to.lat, to.lng));
}

const parent = new Map<string, string>();

function findRoot(id: string): string {
  const current = parent.get(id) ?? id;
  if (current === id) return id;
  const root = findRoot(current);
  parent.set(id, root);
  return root;
}

function unionIds(a: string, b: string) {
  const left = findRoot(a);
  const right = findRoot(b);
  if (left !== right) parent.set(left, right);
}

/** 50m land splits some coasts into fragments a few km apart. Real islands sit farther out. */
const JOIN_KM = 3.5;

function joinTouchingLand() {
  if (parent.size) return;
  loadPolys();
  for (const poly of polys) parent.set(poly.id, poly.id);
  const cell = 0.05;
  const buckets = new Map<string, Array<{ id: string; a: number[]; b: number[] }>>();
  const keyOf = (lng: number, lat: number) => `${Math.floor(lng / cell)}:${Math.floor(lat / cell)}`;
  for (const poly of polys) {
    const ring = poly.rings[0];
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[j];
      const b = ring[i];
      const x0 = Math.floor(Math.min(a[0], b[0]) / cell);
      const x1 = Math.floor(Math.max(a[0], b[0]) / cell);
      const y0 = Math.floor(Math.min(a[1], b[1]) / cell);
      const y1 = Math.floor(Math.max(a[1], b[1]) / cell);
      for (let x = x0; x <= x1; x += 1) {
        for (let y = y0; y <= y1; y += 1) {
          const key = `${x}:${y}`;
          const list = buckets.get(key) ?? [];
          list.push({ id: poly.id, a, b });
          buckets.set(key, list);
        }
      }
    }
  }
  const nearEdge = (lat: number, lng: number, selfId: string) => {
    const cx = Math.floor(lng / cell);
    const cy = Math.floor(lat / cell);
    for (let x = cx - 1; x <= cx + 1; x += 1) {
      for (let y = cy - 1; y <= cy + 1; y += 1) {
        for (const edge of buckets.get(`${x}:${y}`) ?? []) {
          if (edge.id === selfId) continue;
          if (pointToSegmentKm(lat, lng, edge.a, edge.b) <= JOIN_KM) unionIds(selfId, edge.id);
        }
      }
    }
  };
  for (const poly of polys) {
    const ring = poly.rings[0];
    for (let i = 0; i < ring.length; i += 1) {
      const [lng, lat] = ring[i];
      nearEdge(lat, lng, poly.id);
      const next = ring[(i + 1) % ring.length];
      nearEdge((lat + next[1]) / 2, (lng + next[0]) / 2, poly.id);
    }
  }
}

let links: Set<string> | null = null;

function linkKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function landmassLinks(): Set<string> {
  if (links) return links;
  links = new Set();
  for (const [left, right] of LINK_POINTS) {
    const a = landmassId(left.lat, left.lng);
    const b = landmassId(right.lat, right.lng);
    if (a !== b) links.add(linkKey(a, b));
  }
  return links;
}

function linked(a: string, b: string): boolean {
  if (a === b) return true;
  return landmassLinks().has(linkKey(a, b));
}

function interpolate(from: LandPoint, to: LandPoint, t: number): LandPoint {
  return {
    lat: from.lat + (to.lat - from.lat) * t,
    lng: from.lng + (to.lng - from.lng) * t,
  };
}

/**
 * Land when the saved points share a landmass, or a listed fixed link, and the
 * path does not sit in open water. Otherwise water. Missing numbers are unknown.
 */
export function crossingBetweenPoints(from: LandPoint | null, to: LandPoint | null): LandCrossing {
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
  const km = distanceKm({ lat: from.lat, lon: from.lng }, { lat: to.lat, lon: to.lng });
  if (km < 1) return 'land';
  const fromId = landmassId(from.lat, from.lng);
  const toId = landmassId(to.lat, to.lng);
  const steps = Math.max(2, Math.ceil(km / SAMPLE_KM));
  let waterKm = 0;
  let longestWater = 0;
  for (let i = 1; i < steps; i += 1) {
    const point = interpolate(from, to, i / steps);
    if (onAnyLand(point.lat, point.lng)) {
      if (waterKm > longestWater) longestWater = waterKm;
      waterKm = 0;
    } else {
      waterKm += km / steps;
    }
  }
  if (waterKm > longestWater) longestWater = waterKm;
  const openWater = longestWater > COAST_GAP_KM;
  if (!openWater && (fromId === toId || linked(fromId, toId))) return 'land';
  if (linked(fromId, toId) && fromId !== toId) return 'land';
  if (fromId === toId && !openWater) return 'land';
  return 'water';
}
