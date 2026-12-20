/**
 * Planning airfare from the airports on this trip.
 * Home to the arrival airport, then the return airport home.
 * Party total, matching Expedia and Aviasales.
 */

import { airports } from '@/data/airports';
import { knownAirportCode } from '@/lib/flight-airports';
import { distanceKm } from '@/lib/geocode-place';
import { lookupIslandPlace } from '@/lib/island-places';

type Coord = { lat: number; lon: number };

/** Airport coordinates used only to measure the route. */
const AIRPORT_COORD: Record<string, Coord> = {
  YVR: { lat: 49.1947, lon: -123.1792 },
  YYZ: { lat: 43.6777, lon: -79.6248 },
  YUL: { lat: 45.4706, lon: -73.7408 },
  YYJ: { lat: 48.6469, lon: -123.4258 },
  YYC: { lat: 51.1314, lon: -114.0103 },
  YEG: { lat: 53.3097, lon: -113.5797 },
  JFK: { lat: 40.6413, lon: -73.7781 },
  LAX: { lat: 33.9416, lon: -118.4085 },
  ORD: { lat: 41.9742, lon: -87.9073 },
  DFW: { lat: 32.8998, lon: -97.0403 },
  MIA: { lat: 25.7959, lon: -80.287 },
  SFO: { lat: 37.6213, lon: -122.379 },
  SEA: { lat: 47.4502, lon: -122.3088 },
  BOS: { lat: 42.3656, lon: -71.0096 },
  ATL: { lat: 33.6407, lon: -84.4277 },
  LAS: { lat: 36.084, lon: -115.1537 },
  DEN: { lat: 39.8561, lon: -104.6737 },
  MEX: { lat: 19.4363, lon: -99.0721 },
  CUN: { lat: 21.0365, lon: -86.8771 },
  CDG: { lat: 49.0097, lon: 2.5479 },
  LHR: { lat: 51.47, lon: -0.4543 },
  AMS: { lat: 52.3105, lon: 4.7683 },
  FRA: { lat: 50.0379, lon: 8.5622 },
  MAD: { lat: 40.4983, lon: -3.5676 },
  BCN: { lat: 41.2974, lon: 2.0833 },
  FCO: { lat: 41.8003, lon: 12.2389 },
  MXP: { lat: 45.6306, lon: 8.7281 },
  ZRH: { lat: 47.4647, lon: 8.5492 },
  VIE: { lat: 48.1103, lon: 16.5697 },
  CPH: { lat: 55.618, lon: 12.656 },
  ARN: { lat: 59.6519, lon: 17.9186 },
  OSL: { lat: 60.1939, lon: 11.1004 },
  HEL: { lat: 60.3172, lon: 24.9633 },
  WAW: { lat: 52.1657, lon: 20.9671 },
  PRG: { lat: 50.1008, lon: 14.26 },
  BUD: { lat: 47.4298, lon: 19.2611 },
  BTS: { lat: 48.1702, lon: 17.2127 },
  IST: { lat: 41.2753, lon: 28.7519 },
  ATH: { lat: 37.9364, lon: 23.9445 },
  DUB: { lat: 53.4264, lon: -6.2499 },
  EDI: { lat: 55.95, lon: -3.3725 },
  MAN: { lat: 53.3537, lon: -2.275 },
  NRT: { lat: 35.772, lon: 140.3929 },
  HND: { lat: 35.5494, lon: 139.7798 },
  ICN: { lat: 37.4602, lon: 126.4407 },
  PEK: { lat: 40.0799, lon: 116.6031 },
  PVG: { lat: 31.1443, lon: 121.8083 },
  HKG: { lat: 22.308, lon: 113.9185 },
  SIN: { lat: 1.3644, lon: 103.9915 },
  BKK: { lat: 13.69, lon: 100.7501 },
  DEL: { lat: 28.5562, lon: 77.1 },
  BOM: { lat: 19.0896, lon: 72.8656 },
  BLR: { lat: 13.1986, lon: 77.7066 },
  KUL: { lat: 2.7456, lon: 101.7099 },
  CGK: { lat: -6.1256, lon: 106.6558 },
  DPS: { lat: -8.7482, lon: 115.1672 },
  LOP: { lat: -8.7573, lon: 116.2767 },
  LBJ: { lat: -8.4867, lon: 119.889 },
  MDC: { lat: 1.5493, lon: 124.9259 },
  MNL: { lat: 14.5086, lon: 121.0196 },
  HAN: { lat: 21.2212, lon: 105.8072 },
  SGN: { lat: 10.8188, lon: 106.652 },
  SYD: { lat: -33.9399, lon: 151.1753 },
  MEL: { lat: -37.669, lon: 144.841 },
  BNE: { lat: -27.3842, lon: 153.1175 },
  PER: { lat: -31.9403, lon: 115.967 },
  AKL: { lat: -37.0082, lon: 174.785 },
  WLG: { lat: -41.3272, lon: 174.8053 },
  EZE: { lat: -34.8222, lon: -58.5358 },
  GRU: { lat: -23.4356, lon: -46.4731 },
  GIG: { lat: -22.81, lon: -43.2506 },
  LIM: { lat: -12.0219, lon: -77.1143 },
  SCL: { lat: -33.393, lon: -70.7858 },
  BOG: { lat: 4.7016, lon: -74.1469 },
  UIO: { lat: -0.1292, lon: -78.3575 },
  JNB: { lat: -26.1392, lon: 28.246 },
  CPT: { lat: -33.9715, lon: 18.6021 },
  CAI: { lat: 30.1219, lon: 31.4056 },
  NBO: { lat: -1.3192, lon: 36.9278 },
  LOS: { lat: 6.5774, lon: 3.3212 },
  CMN: { lat: 33.3675, lon: -7.59 },
  TUN: { lat: 36.851, lon: 10.2272 },
  DXB: { lat: 25.2532, lon: 55.3657 },
  AUH: { lat: 24.433, lon: 54.6511 },
  DOH: { lat: 25.2731, lon: 51.6081 },
  RUH: { lat: 24.9576, lon: 46.6988 },
  JED: { lat: 21.6796, lon: 39.1565 },
  TLV: { lat: 32.0114, lon: 34.8867 },
  AMM: { lat: 31.7226, lon: 35.9932 },
  BEY: { lat: 33.8209, lon: 35.4884 },
};

export type FlightRoute = {
  home: string;
  arrive: string;
  leave: string;
};

function airportCoord(code: string): Coord | null {
  const known = AIRPORT_COORD[code];
  if (known) return known;
  const island = lookupIslandPlace(code);
  if (island) return { lat: island.lat, lon: island.lng };
  return null;
}

function placeAirport(label: string | null | undefined): string | null {
  const code = knownAirportCode(label);
  if (code) return code;
  const city = (label ?? '').split(',')[0]?.trim();
  if (!city) return null;
  const hit = airports.find((airport) => airport.city.toLowerCase() === city.toLowerCase());
  return hit?.code ?? null;
}

/** One-way economy guess per person from the kilometres between two airports. */
export function oneWayFareUsd(fromCode: string, toCode: string): number | null {
  if (!fromCode || !toCode || fromCode === toCode) return 0;
  const from = airportCoord(fromCode);
  const to = airportCoord(toCode);
  if (!from || !to) return null;
  const km = distanceKm(from, to);
  const fare = km < 700 ? 70 + km * 0.14 : km < 3500 ? 110 + km * 0.07 : 160 + km * 0.048;
  return Math.round(fare);
}

export function flightRouteForTrip(input: {
  origin?: string | null;
  stops: Array<{ destination?: string; city?: string; country?: string }>;
  returnFrom?: { city?: string | null; country?: string | null } | string | null;
}): FlightRoute | null {
  const home = placeAirport(input.origin);
  const first = input.stops[0];
  const last = input.stops[input.stops.length - 1];
  if (!home || !first || !last) return null;
  const arrive = placeAirport(first.destination || first.city);
  const returnLabel =
    typeof input.returnFrom === 'string'
      ? input.returnFrom
      : input.returnFrom?.city
        ? [input.returnFrom.city, input.returnFrom.country].filter(Boolean).join(', ')
        : last.destination || last.city;
  const leave = placeAirport(returnLabel);
  if (!arrive || !leave) return null;
  return { home, arrive, leave };
}

/**
 * Party airfare for this route.
 * Round trip when the trip flies home from the arrival airport.
 * Open-jaw when the return airport is different, as with DPS in and LBJ out.
 */
export function routeFlightsUsd(input: {
  origin?: string | null;
  stops: Array<{ destination?: string; city?: string; country?: string }>;
  travelers: number;
  returnFrom?: { city?: string | null; country?: string | null } | string | null;
}): number | null {
  const route = flightRouteForTrip(input);
  if (!route) return null;
  const outbound = oneWayFareUsd(route.home, route.arrive);
  const inbound = oneWayFareUsd(route.leave, route.home);
  if (outbound == null || inbound == null) return null;
  const party = Math.max(1, Math.round(input.travelers) || 1);
  const perPerson =
    route.arrive === route.leave ? Math.round((outbound + inbound) * 0.92) : outbound + inbound;
  return Math.round(perPerson * party);
}
