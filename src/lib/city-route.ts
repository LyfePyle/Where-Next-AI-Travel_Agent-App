/**
 * Order picked cities as a trip: start at the country's main arrival city,
 * then walk to the nearest remaining city. A dragged order replaces this.
 */

import { englishCountryName, foldCountryKey } from '@/lib/english-country';
import { kmBetween } from '@/lib/geocode-itinerary-block';
import { islandGateway, lookupIslandPlace } from '@/lib/island-places';

export type RouteCity = {
  id: string;
  city?: string;
  country?: string;
  destination: string;
  lat?: number;
  lng?: number;
};

type Gateway = { city: string; lat: number; lng: number; aliases?: string[] };

const ARRIVALS: Array<{ countries: string[]; gateway: Gateway }> = [
  { countries: ['thailand'], gateway: { city: 'Bangkok', lat: 13.7563, lng: 100.5018 } },
  { countries: ['vietnam'], gateway: { city: 'Ho Chi Minh City', lat: 10.8231, lng: 106.6297, aliases: ['Saigon'] } },
  { countries: ['japan'], gateway: { city: 'Tokyo', lat: 35.6762, lng: 139.6503 } },
  { countries: ['south korea', 'korea'], gateway: { city: 'Seoul', lat: 37.5665, lng: 126.978 } },
  { countries: ['taiwan'], gateway: { city: 'Taipei', lat: 25.033, lng: 121.5654 } },
  { countries: ['singapore'], gateway: { city: 'Singapore', lat: 1.3521, lng: 103.8198 } },
  { countries: ['malaysia'], gateway: { city: 'Kuala Lumpur', lat: 3.139, lng: 101.6869 } },
  { countries: ['indonesia'], gateway: { city: 'Jakarta', lat: -6.2088, lng: 106.8456 } },
  { countries: ['philippines'], gateway: { city: 'Manila', lat: 14.5995, lng: 120.9842 } },
  { countries: ['cambodia'], gateway: { city: 'Phnom Penh', lat: 11.5564, lng: 104.9282 } },
  { countries: ['laos'], gateway: { city: 'Vientiane', lat: 17.9757, lng: 102.6331 } },
  { countries: ['france'], gateway: { city: 'Paris', lat: 48.8566, lng: 2.3522 } },
  { countries: ['united kingdom', 'uk', 'great britain', 'britain', 'england'], gateway: { city: 'London', lat: 51.5074, lng: -0.1278 } },
  { countries: ['ireland'], gateway: { city: 'Dublin', lat: 53.3498, lng: -6.2603 } },
  { countries: ['italy'], gateway: { city: 'Rome', lat: 41.9028, lng: 12.4964 } },
  { countries: ['spain'], gateway: { city: 'Madrid', lat: 40.4168, lng: -3.7038 } },
  { countries: ['portugal'], gateway: { city: 'Lisbon', lat: 38.7223, lng: -9.1393 } },
  { countries: ['germany'], gateway: { city: 'Frankfurt', lat: 50.1109, lng: 8.6821 } },
  { countries: ['netherlands', 'the netherlands'], gateway: { city: 'Amsterdam', lat: 52.3676, lng: 4.9041 } },
  { countries: ['greece'], gateway: { city: 'Athens', lat: 37.9838, lng: 23.7275 } },
  { countries: ['czech republic', 'czechia'], gateway: { city: 'Prague', lat: 50.0755, lng: 14.4378 } },
  { countries: ['hungary'], gateway: { city: 'Budapest', lat: 47.4979, lng: 19.0402 } },
  { countries: ['austria'], gateway: { city: 'Vienna', lat: 48.2082, lng: 16.3738 } },
  { countries: ['switzerland'], gateway: { city: 'Zurich', lat: 47.3769, lng: 8.5417 } },
  { countries: ['croatia'], gateway: { city: 'Zagreb', lat: 45.815, lng: 15.9819 } },
  { countries: ['turkey'], gateway: { city: 'Istanbul', lat: 41.0082, lng: 28.9784 } },
  { countries: ['morocco'], gateway: { city: 'Casablanca', lat: 33.5731, lng: -7.5898 } },
  { countries: ['egypt'], gateway: { city: 'Cairo', lat: 30.0444, lng: 31.2357 } },
  { countries: ['south africa'], gateway: { city: 'Johannesburg', lat: -26.2041, lng: 28.0473 } },
  { countries: ['kenya'], gateway: { city: 'Nairobi', lat: -1.2921, lng: 36.8219 } },
  { countries: ['australia'], gateway: { city: 'Sydney', lat: -33.8688, lng: 151.2093 } },
  { countries: ['new zealand'], gateway: { city: 'Auckland', lat: -36.8509, lng: 174.7645 } },
  { countries: ['canada'], gateway: { city: 'Toronto', lat: 43.6532, lng: -79.3832 } },
  { countries: ['united states', 'united states of america', 'usa', 'us'], gateway: { city: 'New York', lat: 40.7128, lng: -74.006, aliases: ['New York City'] } },
  { countries: ['mexico'], gateway: { city: 'Mexico City', lat: 19.4326, lng: -99.1332 } },
  { countries: ['brazil'], gateway: { city: 'Sao Paulo', lat: -23.5558, lng: -46.6396, aliases: ['São Paulo'] } },
  { countries: ['argentina'], gateway: { city: 'Buenos Aires', lat: -34.6037, lng: -58.3816 } },
  { countries: ['peru'], gateway: { city: 'Lima', lat: -12.0464, lng: -77.0428 } },
  { countries: ['colombia'], gateway: { city: 'Bogota', lat: 4.711, lng: -74.0721, aliases: ['Bogotá'] } },
  { countries: ['chile'], gateway: { city: 'Santiago', lat: -33.4489, lng: -70.6693 } },
  { countries: ['costa rica'], gateway: { city: 'San Jose', lat: 9.9281, lng: -84.0907, aliases: ['San José'] } },
  { countries: ['india'], gateway: { city: 'Delhi', lat: 28.6139, lng: 77.209, aliases: ['New Delhi'] } },
  { countries: ['nepal'], gateway: { city: 'Kathmandu', lat: 27.7172, lng: 85.324 } },
  { countries: ['united arab emirates', 'uae'], gateway: { city: 'Dubai', lat: 25.2048, lng: 55.2708 } },
  { countries: ['iceland'], gateway: { city: 'Reykjavik', lat: 64.1466, lng: -21.9426, aliases: ['Reykjavík'] } },
];

const gatewayByCountry = new Map<string, Gateway>();
for (const row of ARRIVALS) {
  for (const country of row.countries) gatewayByCountry.set(country, row.gateway);
}

export function arrivalGateway(country: string | undefined): Gateway | null {
  const key = foldCountryKey(englishCountryName(country || '') || country || '');
  return gatewayByCountry.get(key) ?? null;
}

const BALI_GATEWAY: Gateway = { city: 'Denpasar', lat: -8.7482, lng: 115.1672, aliases: ['Bali'] };

/** Bali-only Indonesia trips arrive in Denpasar. A Jakarta stop still starts in Jakarta. */
function arrivalForStops(stops: RouteCity[], country: string): Gateway | null {
  const gateway = arrivalGateway(country);
  if (foldCountryKey(englishCountryName(country) || country) !== 'indonesia') return gateway;
  const names = stops.map((stop) => placeKey(cityName(stop)));
  if (names.some((name) => name === 'jakarta')) return gateway;
  const baliArea = stops.every((stop) => {
    const place = lookupIslandPlace(cityName(stop));
    return Boolean(place && ['bali', 'penida', 'lembongan', 'lombok', 'gili-air', 'gili-trawangan', 'gili-meno', 'flores'].includes(place.island));
  });
  return baliArea ? BALI_GATEWAY : gateway;
}

function placeKey(name: string): string {
  return foldCountryKey(name).replace(/^(koh|ko|pulau)\s+/, '');
}

function cityName(stop: RouteCity): string {
  return (stop.city || stop.destination.split(',')[0] || '').trim();
}

function matchesGateway(stop: RouteCity, gateway: Gateway): boolean {
  const name = placeKey(cityName(stop));
  if (!name) return false;
  const names = [gateway.city, ...(gateway.aliases ?? [])];
  return names.some((candidate) => placeKey(candidate) === name);
}

/** Coordinates already on the stop, or the known arrival city. */
export function routePoint(stop: RouteCity): { lat: number; lng: number } | null {
  if (Number.isFinite(stop.lat) && Number.isFinite(stop.lng)) {
    return { lat: stop.lat as number, lng: stop.lng as number };
  }
  const gateway = arrivalGateway(stop.country);
  if (gateway && matchesGateway(stop, gateway)) {
    return { lat: gateway.lat, lng: gateway.lng };
  }
  return null;
}

function dominantCountry(stops: RouteCity[]): string {
  const counts = new Map<string, { country: string; n: number; first: number }>();
  stops.forEach((stop, index) => {
    const country = (stop.country || '').trim();
    if (!country) return;
    const key = foldCountryKey(englishCountryName(country) || country);
    const row = counts.get(key);
    if (row) row.n += 1;
    else counts.set(key, { country, n: 1, first: index });
  });
  let best: { country: string; n: number; first: number } | null = null;
  for (const row of counts.values()) {
    if (!best || row.n > best.n || (row.n === best.n && row.first < best.first)) best = row;
  }
  return best?.country ?? stops[0]?.country ?? '';
}

function numbered<T extends RouteCity>(stops: T[]): T[] {
  return stops.map((stop, index) => ({ ...stop, order: index }));
}

/**
 * Start at the main arrival city when it is selected, otherwise the selected
 * city closest to that airport, then nearest-neighbour. Cities with no
 * coordinates stay in their current order after the routed ones.
 */
export function orderCitiesByRoute<T extends RouteCity>(stops: T[]): T[] {
  if (stops.length < 2) return numbered(stops);

  const country = dominantCountry(stops);
  const gateway = arrivalForStops(stops, country);
  const located: Array<{ stop: T; lat: number; lng: number; index: number }> = [];
  const missing: T[] = [];
  stops.forEach((stop, index) => {
    const point = routePoint(stop);
    if (point) located.push({ stop, ...point, index });
    else missing.push(stop);
  });

  if (located.length === 0) {
    const named = gateway ? stops.findIndex((stop) => matchesGateway(stop, gateway)) : -1;
    if (named < 0) return numbered(stops);
    return numbered([stops[named], ...stops.filter((_, index) => index !== named)]);
  }

  let start = 0;
  if (gateway) {
    const named = located.findIndex((item) => matchesGateway(item.stop, gateway));
    if (named >= 0) start = named;
    else {
      let bestKm = Infinity;
      located.forEach((item, index) => {
        const km = kmBetween(item, gateway);
        if (km < bestKm) {
          bestKm = km;
          start = index;
        }
      });
    }
  }

  const pool = located.filter((_, index) => index !== start);
  const route = [located[start]];
  while (pool.length > 0) {
    const here = route[route.length - 1];
    let best = 0;
    let bestKm = Infinity;
    pool.forEach((item, index) => {
      const km = kmBetween(here, item);
      if (km < bestKm) {
        bestKm = km;
        best = index;
      }
    });
    route.push(pool.splice(best, 1)[0]);
  }

  return numbered(finishIslandRoute([...route.map((item) => item.stop), ...missing]));
}

/** Keep the first stop, put an island with no airport last, and the boat port just before it. */
function finishIslandRoute<T extends RouteCity>(stops: T[]): T[] {
  if (stops.length < 3) return stops;
  const islandIndex = stops.findIndex((stop, index) => index > 0 && islandGateway(cityName(stop)));
  if (islandIndex < 0) return stops;
  const island = stops[islandIndex];
  const withoutIsland = stops.filter((_, index) => index !== islandIndex);
  const gate = islandGateway(cityName(island));
  const portIndex = gate
    ? withoutIsland.findIndex((stop) => placeKey(cityName(stop)) === placeKey(gate.port))
    : -1;
  if (portIndex < 0) return [...withoutIsland, island];
  const port = withoutIsland[portIndex];
  const rest = withoutIsland.filter((_, index) => index !== portIndex);
  return [...rest, port, island];
}

/** Keep a dragged order. Cities added later go on the end. */
export function orderWithLock<T extends RouteCity>(lockedIds: string[], stops: T[]): string[] {
  const byId = new Map(stops.map((stop) => [stop.id, stop]));
  const kept = lockedIds.filter((id) => byId.has(id));
  const seen = new Set(kept);
  const added = stops.filter((stop) => !seen.has(stop.id)).map((stop) => stop.id);
  return [...kept, ...added];
}

export function reorderIds(ids: string[], draggedId: string, targetId: string): string[] {
  const from = ids.indexOf(draggedId);
  const to = ids.indexOf(targetId);
  if (from < 0 || to < 0 || from === to) return ids;
  const next = [...ids];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

function scoreCityHit(
  row: { city?: string; type?: string; importance?: number },
  wanted: string
): number {
  const name = placeKey(row.city || '');
  const nameScore = name === wanted ? 100 : name.startsWith(wanted) || wanted.startsWith(name) ? 60 : 0;
  const typeScore = row.type === 'City' || row.type === 'Town' || row.type === 'Island' ? 30 : 0;
  return nameScore + typeScore + (row.importance ?? 0) / 100;
}

/** Photon lookup for a city that has no coordinates yet. Not an AI call. */
export async function suggestCityCoord(
  city: string,
  country: string
): Promise<{ lat: number; lng: number } | null> {
  const query = country ? `${city}, ${country}` : city;
  const params = new URLSearchParams({ q: query });
  const gateway = arrivalGateway(country);
  if (gateway) {
    params.set('lat', String(gateway.lat));
    params.set('lng', String(gateway.lng));
  }
  const response = await fetch(`/api/places/suggest?${params.toString()}`);
  if (!response.ok) return null;
  const data = (await response.json()) as {
    suggestions?: Array<{ city?: string; country?: string; lat?: number; lng?: number; importance?: number }>;
  };
  const rows = Array.isArray(data.suggestions) ? data.suggestions : [];
  const wanted = placeKey(city);
  const countryKey = foldCountryKey(englishCountryName(country) || country);
  const inCountry = rows.filter((row) => {
    if (!countryKey) return true;
    const rowCountry = foldCountryKey(englishCountryName(row.country || '') || row.country || '');
    return rowCountry === countryKey;
  });
  const pool = inCountry.length > 0 ? inCountry : rows;
  const ranked = [...pool].sort((a, b) => scoreCityHit(b, wanted) - scoreCityHit(a, wanted));
  const row = ranked[0];
  if (!row || !Number.isFinite(row.lat) || !Number.isFinite(row.lng)) return null;
  return { lat: row.lat as number, lng: row.lng as number };
}
