/**
 * Islands and the towns people actually stay in.
 * A regency or a whole island is not a stop. A drive is not a way across water.
 */

import { distanceKm } from '@/lib/geocode-place';
import { cleanCityName, stripIslandAffixes } from '@/lib/place-display-name';
import type { TripStop } from '@/types/trip';

/** A water hop longer than this is a flight. Shorter ones are a fast boat. */
export const WATER_FLY_KM = 180;

export interface IslandPlace {
  names: string[];
  island: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
  airport: string | null;
  airportName: string | null;
  /** The whole island or country. Never store it as a stop. */
  dropAsStop?: boolean;
}

interface CatalogPlace extends IslandPlace {
  keys: string[];
}

function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function entry(place: IslandPlace): CatalogPlace {
  return { ...place, keys: place.names.map(fold) };
}

const CATALOG: CatalogPlace[] = [
  entry({ names: ['ubud'], island: 'bali', city: 'Ubud', country: 'Indonesia', lat: -8.5069, lng: 115.2625, airport: 'DPS', airportName: 'Denpasar' }),
  entry({ names: ['lovina', 'buleleng', 'kabupaten buleleng'], island: 'bali', city: 'Lovina', country: 'Indonesia', lat: -8.1596, lng: 115.025, airport: 'DPS', airportName: 'Denpasar' }),
  entry({ names: ['munduk'], island: 'bali', city: 'Munduk', country: 'Indonesia', lat: -8.265, lng: 115.078, airport: 'DPS', airportName: 'Denpasar' }),
  entry({ names: ['seminyak'], island: 'bali', city: 'Seminyak', country: 'Indonesia', lat: -8.6913, lng: 115.168, airport: 'DPS', airportName: 'Denpasar' }),
  entry({ names: ['canggu'], island: 'bali', city: 'Canggu', country: 'Indonesia', lat: -8.6478, lng: 115.1385, airport: 'DPS', airportName: 'Denpasar' }),
  entry({ names: ['uluwatu'], island: 'bali', city: 'Uluwatu', country: 'Indonesia', lat: -8.829, lng: 115.085, airport: 'DPS', airportName: 'Denpasar' }),
  entry({ names: ['sanur'], island: 'bali', city: 'Sanur', country: 'Indonesia', lat: -8.708, lng: 115.263, airport: 'DPS', airportName: 'Denpasar' }),
  entry({ names: ['kuta'], island: 'bali', city: 'Kuta', country: 'Indonesia', lat: -8.722, lng: 115.169, airport: 'DPS', airportName: 'Denpasar' }),
  entry({ names: ['denpasar'], island: 'bali', city: 'Denpasar', country: 'Indonesia', lat: -8.67, lng: 115.212, airport: 'DPS', airportName: 'Denpasar' }),
  entry({ names: ['amed'], island: 'bali', city: 'Amed', country: 'Indonesia', lat: -8.336, lng: 115.652, airport: 'DPS', airportName: 'Denpasar' }),
  entry({ names: ['tulamben'], island: 'bali', city: 'Tulamben', country: 'Indonesia', lat: -8.277, lng: 115.593, airport: 'DPS', airportName: 'Denpasar' }),
  entry({ names: ['pemuteran'], island: 'bali', city: 'Pemuteran', country: 'Indonesia', lat: -8.143, lng: 114.655, airport: 'DPS', airportName: 'Denpasar' }),
  entry({ names: ['padangbai', 'padang bai'], island: 'bali', city: 'Padangbai', country: 'Indonesia', lat: -8.531, lng: 115.509, airport: 'DPS', airportName: 'Denpasar' }),
  entry({ names: ['candidasa'], island: 'bali', city: 'Candidasa', country: 'Indonesia', lat: -8.507, lng: 115.566, airport: 'DPS', airportName: 'Denpasar' }),
  entry({ names: ['sidemen'], island: 'bali', city: 'Sidemen', country: 'Indonesia', lat: -8.487, lng: 115.445, airport: 'DPS', airportName: 'Denpasar' }),
  entry({ names: ['nusa dua'], island: 'bali', city: 'Nusa Dua', country: 'Indonesia', lat: -8.8004, lng: 115.231, airport: 'DPS', airportName: 'Denpasar' }),
  entry({ names: ['bali', 'pulau bali'], island: 'bali', city: 'Bali', country: 'Indonesia', lat: -8.34, lng: 115.09, airport: 'DPS', airportName: 'Denpasar', dropAsStop: true }),
  entry({ names: ['nusa lembongan', 'lembongan'], island: 'lembongan', city: 'Nusa Lembongan', country: 'Indonesia', lat: -8.6814, lng: 115.444, airport: 'DPS', airportName: 'Denpasar' }),
  entry({ names: ['nusa penida', 'penida', 'nusa penida island'], island: 'penida', city: 'Nusa Penida', country: 'Indonesia', lat: -8.727, lng: 115.544, airport: 'DPS', airportName: 'Denpasar' }),
  entry({ names: ['lombok', 'lombok island'], island: 'lombok', city: 'Lombok', country: 'Indonesia', lat: -8.757, lng: 116.277, airport: 'LOP', airportName: 'Lombok', dropAsStop: true }),
  entry({ names: ['mataram'], island: 'lombok', city: 'Mataram', country: 'Indonesia', lat: -8.583, lng: 116.117, airport: 'LOP', airportName: 'Lombok' }),
  entry({ names: ['praya'], island: 'lombok', city: 'Praya', country: 'Indonesia', lat: -8.705, lng: 116.27, airport: 'LOP', airportName: 'Lombok' }),
  entry({ names: ['gili air'], island: 'gili-air', city: 'Gili Air', country: 'Indonesia', lat: -8.357, lng: 116.081, airport: 'LOP', airportName: 'Lombok' }),
  entry({ names: ['gili trawangan'], island: 'gili-trawangan', city: 'Gili Trawangan', country: 'Indonesia', lat: -8.35, lng: 116.037, airport: 'LOP', airportName: 'Lombok' }),
  entry({ names: ['gili meno'], island: 'gili-meno', city: 'Gili Meno', country: 'Indonesia', lat: -8.352, lng: 116.058, airport: 'LOP', airportName: 'Lombok' }),
  entry({ names: ['gili islands', 'gili isles'], island: 'gili-islands', city: 'Gili Islands', country: 'Indonesia', lat: -8.35, lng: 116.04, airport: 'LOP', airportName: 'Lombok', dropAsStop: true }),
  entry({ names: ['labuan bajo'], island: 'flores', city: 'Labuan Bajo', country: 'Indonesia', lat: -8.496, lng: 119.888, airport: 'LBJ', airportName: 'Labuan Bajo' }),
  entry({ names: ['flores', 'flores island'], island: 'flores', city: 'Flores', country: 'Indonesia', lat: -8.65, lng: 121.08, airport: 'LBJ', airportName: 'Labuan Bajo', dropAsStop: true }),
  entry({ names: ['komodo', 'komodo island'], island: 'komodo', city: 'Komodo', country: 'Indonesia', lat: -8.55, lng: 119.45, airport: 'LBJ', airportName: 'Labuan Bajo', dropAsStop: true }),
  entry({ names: ['java', 'java island'], island: 'java', city: 'Java', country: 'Indonesia', lat: -7.6, lng: 110.4, airport: null, airportName: null, dropAsStop: true }),
  entry({ names: ['sumatra', 'sumatera', 'sumatra island'], island: 'sumatra', city: 'Sumatra', country: 'Indonesia', lat: 0.5, lng: 101.5, airport: null, airportName: null, dropAsStop: true }),
  entry({ names: ['sumba', 'sumba island'], island: 'sumba', city: 'Sumba', country: 'Indonesia', lat: -9.65, lng: 120.0, airport: null, airportName: null, dropAsStop: true }),
  entry({ names: ['sulawesi', 'sulawesi island'], island: 'sulawesi', city: 'Sulawesi', country: 'Indonesia', lat: -2.0, lng: 121.0, airport: 'MDC', airportName: 'Manado', dropAsStop: true }),
  entry({ names: ['papua', 'west papua'], island: 'papua', city: 'Papua', country: 'Indonesia', lat: -4.0, lng: 138.0, airport: null, airportName: null, dropAsStop: true }),
  entry({ names: ['borneo', 'kalimantan'], island: 'borneo', city: 'Borneo', country: 'Indonesia', lat: 0.0, lng: 114.0, airport: null, airportName: null, dropAsStop: true }),
  entry({ names: ['bunaken'], island: 'bunaken', city: 'Bunaken', country: 'Indonesia', lat: 1.623, lng: 124.762, airport: 'MDC', airportName: 'Manado' }),
  entry({ names: ['manado'], island: 'sulawesi', city: 'Manado', country: 'Indonesia', lat: 1.474, lng: 124.842, airport: 'MDC', airportName: 'Manado' }),
  entry({ names: ['tangkoko'], island: 'sulawesi', city: 'Tangkoko', country: 'Indonesia', lat: 1.57, lng: 125.16, airport: 'MDC', airportName: 'Manado' }),
  entry({ names: ['mykonos', 'mikonos'], island: 'mykonos', city: 'Mykonos', country: 'Greece', lat: 37.4467, lng: 25.3289, airport: 'JMK', airportName: 'Mykonos' }),
  entry({ names: ['santorini', 'thira', 'fira'], island: 'santorini', city: 'Santorini', country: 'Greece', lat: 36.3932, lng: 25.4615, airport: 'JTR', airportName: 'Santorini' }),
  entry({ names: ['sicily', 'sicilia'], island: 'sicily', city: 'Sicily', country: 'Italy', lat: 37.6, lng: 14.0, airport: null, airportName: null, dropAsStop: true }),
].map((place) => place);

const BY_KEY = new Map<string, CatalogPlace>();
for (const place of CATALOG) {
  for (const key of place.keys) BY_KEY.set(key, place);
}

/** Towns and islands already in the stay catalog. */
export function islandStayNames(): string[] {
  return [...new Set(CATALOG.map((place) => place.city))];
}

export function lookupIslandPlace(label: string): IslandPlace | null {
  const head = cleanCityName(label.split(',')[0] ?? label);
  const primary = fold(head);
  if (!primary) return null;
  const direct = BY_KEY.get(primary);
  if (direct) return direct;
  const stripped = fold(stripIslandAffixes(head));
  if (!stripped || stripped === primary) return null;
  return BY_KEY.get(stripped) ?? null;
}

/** Towns people stay in on one island. The island itself is not a town. */
export function stayTownsOnIsland(island: string): string[] {
  const key = fold(island);
  const towns: string[] = [];
  const seen = new Set<string>();
  for (const place of CATALOG) {
    if (place.island !== key || place.dropAsStop) continue;
    const name = place.city.trim();
    const id = name.toLowerCase();
    if (!name || seen.has(id)) continue;
    seen.add(id);
    towns.push(name);
  }
  return towns;
}

export function airportForLabel(label: string): { code: string; name: string } | null {
  const place = lookupIslandPlace(label);
  if (!place?.airport || !place.airportName) return null;
  return { code: place.airport, name: place.airportName };
}

export function airportNameForCode(code: string): string | null {
  const want = code.trim().toUpperCase();
  if (!want) return null;
  const hit = CATALOG.find((place) => place.airport === want && place.airportName);
  return hit?.airportName ?? null;
}

const BOAT_ISLANDS = new Set(['penida', 'lembongan', 'gili-air', 'gili-trawangan', 'gili-meno', 'bunaken']);

export interface IslandGateway {
  port: string;
  portLabel: string;
  airportCity: string;
  airportCode: string;
  airportLabel: string;
}

/** Islands with no airport of their own. Fly from the mainland airport after the boat. */
export function islandGateway(label: string): IslandGateway | null {
  const place = lookupIslandPlace(label);
  if (!place || !BOAT_ISLANDS.has(place.island) || !place.airport || !place.airportName) return null;
  if (place.island === 'penida' || place.island === 'lembongan') {
    return {
      port: 'Sanur',
      portLabel: 'Sanur, Indonesia',
      airportCity: 'Denpasar',
      airportCode: 'DPS',
      airportLabel: 'Denpasar, Indonesia',
    };
  }
  if (place.island.startsWith('gili')) {
    return {
      port: 'Bangsal',
      portLabel: 'Bangsal, Indonesia',
      airportCity: 'Lombok',
      airportCode: 'LOP',
      airportLabel: 'Lombok, Indonesia',
    };
  }
  return {
    port: 'Manado',
    portLabel: 'Manado, Indonesia',
    airportCity: 'Manado',
    airportCode: 'MDC',
    airportLabel: 'Manado, Indonesia',
  };
}

/** City you actually fly home from. Nusa Penida becomes Denpasar. */
export function flyHomeAirportCity(label: string | null | undefined): string {
  const raw = (label ?? '').trim();
  if (!raw) return '';
  const gate = islandGateway(raw);
  if (gate) return gate.airportCity;
  const airport = airportForLabel(raw);
  const city = raw.split(',')[0]?.trim() || raw;
  if (airport?.name && fold(airport.name) !== fold(city)) return airport.name;
  return city;
}

function boatNote(fromLabel: string, toLabel: string): string {
  const fromGate = islandGateway(fromLabel);
  const toGate = islandGateway(toLabel);
  if (toGate && !fromGate) {
    const fromCity = fold(cleanCityName(fromLabel.split(',')[0] ?? fromLabel));
    if (fromCity === fold(toGate.port)) return `Fast boat from ${toGate.port}`;
    return `Drive to ${toGate.port}, then fast boat`;
  }
  if (fromGate && !toGate) return `Fast boat to ${fromGate.port}, then drive`;
  return 'Fast boat';
}

export type WaterHop =
  | { mode: 'ferry'; note: string }
  | { mode: 'fly'; note: string; gateway: string | null; gatewayName: string | null };

/** Both towns fly through the same airport, so the hop is not a flight. */
export function sameIslandAirport(fromLabel: string, toLabel: string): boolean {
  const from = airportForLabel(fromLabel);
  const to = airportForLabel(toLabel);
  return Boolean(from?.code && to?.code && from.code === to.code);
}

/** Different islands. Short crossings are a fast boat. Long ones are a flight. */
export function islandHop(fromLabel: string, toLabel: string): WaterHop | null {
  const from = lookupIslandPlace(fromLabel);
  const to = lookupIslandPlace(toLabel);
  if (!from || !to || from.island === to.island) return null;
  if (from.airport && to.airport && from.airport === to.airport) {
    return { mode: 'ferry', note: boatNote(fromLabel, toLabel) };
  }
  const km = distanceKm({ lat: from.lat, lon: from.lng }, { lat: to.lat, lon: to.lng });
  if (km <= WATER_FLY_KM) return { mode: 'ferry', note: boatNote(fromLabel, toLabel) };
  const gateway = to.airport;
  const gatewayName = to.airportName;
  const note = from.airport && gateway
    ? `Fly ${from.airport}→${gateway}`
    : gateway
      ? `Fly into ${gatewayName ?? gateway} (${gateway})`
      : 'Fly. Change this if a boat is the real way.';
  return { mode: 'fly', note, gateway, gatewayName };
}

/** Town name, English label, and a real coordinate. Whole islands are dropped. */
export function rewriteIslandStop(stop: TripStop): TripStop | null {
  const raw = (stop.city || stop.destination.split(',')[0] || '').trim();
  const cleaned = cleanCityName(raw);
  const place = lookupIslandPlace(cleaned) ?? lookupIslandPlace(raw);
  if (place?.dropAsStop) return null;
  if (!place) {
    if (!cleaned || cleaned === raw) return stop;
    const country = stop.country?.trim() || '';
    return {
      ...stop,
      city: cleaned,
      destination: country ? `${cleaned}, ${country}` : cleaned,
    };
  }
  return {
    ...stop,
    city: place.city,
    country: place.country,
    destination: `${place.city}, ${place.country}`,
    lat: place.lat,
    lng: place.lng,
  };
}

function nightsOf(stop: TripStop): number {
  if (typeof stop.nights === 'number' && stop.nights > 0) return stop.nights;
  if (!stop.startDate || !stop.endDate) return 0;
  const ms =
    Date.parse(`${stop.endDate.slice(0, 10)}T12:00:00Z`) -
    Date.parse(`${stop.startDate.slice(0, 10)}T12:00:00Z`);
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  return Math.round(ms / 86_400_000);
}

/**
 * A dropped stop's nights move to the next stop, which starts earlier.
 * The trip's last date stays. A dropped final stop extends the one before it.
 * Dropping the only stop would blank the trip, so that stop stays.
 */
export function applyIslandStopFixes(stops: TripStop[]): TripStop[] {
  const rewritten = stops.map((stop) => rewriteIslandStop(stop));
  if (rewritten.every((stop) => stop == null)) {
    return stops.map((stop, index) => {
      const raw = (stop.city || stop.destination.split(',')[0] || '').trim();
      const cleaned = cleanCityName(raw);
      const place = lookupIslandPlace(cleaned) ?? lookupIslandPlace(raw);
      if (!place) {
        if (!cleaned || cleaned === raw) return { ...stop, order: index };
        const country = stop.country?.trim() || '';
        return {
          ...stop,
          city: cleaned,
          destination: country ? `${cleaned}, ${country}` : cleaned,
          order: index,
        };
      }
      return {
        ...stop,
        city: place.city,
        country: place.country,
        destination: `${place.city}, ${place.country}`,
        lat: place.lat,
        lng: place.lng,
        order: index,
      };
    });
  }

  const next: TripStop[] = [];
  let carryNights = 0;
  let carryStart: string | undefined;
  let carryEnd: string | undefined;

  for (let i = 0; i < stops.length; i++) {
    const fixed = rewritten[i];
    if (!fixed) {
      carryNights += nightsOf(stops[i]);
      carryStart = carryStart ?? stops[i].startDate;
      if (stops[i].endDate) carryEnd = stops[i].endDate;
      continue;
    }
    if (carryNights > 0) {
      next.push({
        ...fixed,
        startDate: carryStart || fixed.startDate,
        nights: nightsOf(fixed) + carryNights,
        endDate: fixed.endDate,
      });
      carryNights = 0;
      carryStart = undefined;
      carryEnd = undefined;
    } else {
      next.push(fixed);
    }
  }

  if (carryNights > 0 && next.length > 0) {
    const last = next[next.length - 1];
    next[next.length - 1] = {
      ...last,
      nights: nightsOf(last) + carryNights,
      endDate: carryEnd || last.endDate,
    };
  }

  return next.map((stop, index) => ({ ...stop, order: index }));
}
