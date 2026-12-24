/**
 * Home city, derived travel scope, and how you get to each stop.
 *
 * Suggestions are a rules pass (ferry corridors, gateway airports, country).
 * Existing trips use this on load. It never reads or writes itinerary days.
 * A later model pass can replace suggestBetween without a schema change.
 */

import { englishCountryName, englishPlaceLabel } from '@/lib/english-country';
import { airportForLabel, islandGateway, islandHop, lookupIslandPlace, sameIslandAirport } from '@/lib/island-places';
import { nearbyMajorAirport, ownAirportCode } from '@/lib/flight-airports';
import { AIRPORT_COORDS } from '@/lib/airport-coords';
import { installedCities } from '@/lib/nearest-airport';
import { distanceKm } from '@/lib/geocode-place';
import { crossingBetween, landmassesConnected } from '@/lib/land-crossing';
import { countryKey } from '@/lib/stay-local';
import { continentOfPlace, groundLegIsImpossible, sameRailRegion, shortRailHop } from '@/lib/travel-reach';
import type { TripStop } from '@/types/trip';

const RAIL_LEG_KM = 500;
const DRIVE_LEG_KM = 400;
const FERRY_LEG_KM = 250;
const ALT_MIN_KM = 300;
const ALT_MAX_KM = 800;

const RENTAL_BORDERS = [
  new Set(['canada', 'united states', 'usa']),
  new Set(['singapore', 'malaysia']),
  new Set([
    'united kingdom', 'england', 'scotland', 'wales', 'ireland', 'france', 'spain', 'portugal',
    'italy', 'germany', 'switzerland', 'austria', 'hungary', 'slovakia', 'poland', 'czechia',
    'czech republic', 'netherlands', 'belgium', 'luxembourg', 'sweden', 'norway', 'denmark',
    'finland', 'greece', 'croatia', 'slovenia', 'romania', 'bulgaria',
  ]),
];

export type TravelScope = 'local' | 'domestic' | 'international';
export type TravelMode = 'fly' | 'ferry' | 'drive' | 'train' | 'bus';

export const TRAVEL_MODES: { value: TravelMode; label: string }[] = [
  { value: 'fly', label: 'Fly' },
  { value: 'ferry', label: 'Ferry' },
  { value: 'drive', label: 'Drive' },
  { value: 'train', label: 'Train' },
  { value: 'bus', label: 'Bus' },
];

export interface TripLeg {
  id: string;
  fromLabel: string;
  toLabel: string;
  mode: TravelMode;
  /** Airport you actually fly through. Null unless mode is fly. */
  gateway: string | null;
  gatewayName: string | null;
  note: string;
  source: 'inferred' | 'user';
  suggestedMode: TravelMode;
  suggestedNote: string;
  suggestedGateway: string | null;
  suggestedGatewayName: string | null;
}

export interface HomePlace {
  city: string;
  lat: number | null;
  lng: number | null;
  country: string | null;
}

export interface TripContext {
  scope: TravelScope | null;
  legs: TripLeg[];
  originLabel: string;
  originCountry: string | null;
}

const COUNTRIES = new Set([
  'canada',
  'united states',
  'united kingdom',
  'switzerland',
  'france',
  'italy',
  'japan',
  'spain',
  'germany',
  'mexico',
  'australia',
  'new zealand',
  'portugal',
  'greece',
  'iceland',
  'ireland',
  'netherlands',
  'thailand',
  'vietnam',
  'austria',
  'czech republic',
  'czechia',
]);

interface KnownPlace {
  names: string[];
  country: string;
  metro: string;
  /** Airport you depart from when this place is home. */
  airport: string | null;
  airportName: string | null;
  /** Airport to use when this place has none of its own. */
  gateway: string | null;
  gatewayName: string | null;
  transfer: string | null;
}

const KNOWN: KnownPlace[] = [
  place(['north vancouver', 'west vancouver', 'vancouver', 'burnaby', 'richmond', 'new westminster', 'coquitlam', 'port moody', 'delta', 'surrey', 'langley', 'tsawwassen', 'horseshoe bay'], 'canada', 'vancouver', 'YVR', 'Vancouver', null, null, null),
  place(['victoria', 'swartz bay', 'sidney'], 'canada', 'victoria', 'YYJ', 'Victoria', 'YYJ', 'Victoria', null),
  place(['nanaimo', 'departure bay'], 'canada', 'nanaimo', 'YCD', 'Nanaimo', 'YCD', 'Nanaimo', null),
  place(['tofino', 'ucluelet'], 'canada', 'tofino', null, null, null, null, null),
  place(['banff', 'banff national park', 'lake louise', 'canmore'], 'canada', 'banff', null, null, 'YYC', 'Calgary', 'Banff Airporter ~2h'),
  place(['whistler'], 'canada', 'whistler', null, null, 'YVR', 'Vancouver', 'drive ~2h'),
  place(['calgary'], 'canada', 'calgary', 'YYC', 'Calgary', 'YYC', 'Calgary', null),
  place(['jasper'], 'canada', 'jasper', null, null, 'YEG', 'Edmonton', null),
  place(['lucerne', 'luzern'], 'switzerland', 'lucerne', null, null, 'ZRH', 'Zurich', 'train ~1h'),
  place(['zurich', 'zürich'], 'switzerland', 'zurich', 'ZRH', 'Zurich', 'ZRH', 'Zurich', null),
  place(['izmir', 'i̇zmir'], 'turkey', 'izmir', 'ADB', 'Izmir', 'ADB', 'Izmir', null),
  place(['selcuk', 'selçuk'], 'turkey', 'izmir', null, null, 'ADB', 'Izmir', 'about 1h'),
];

function place(
  names: string[],
  country: string,
  metro: string,
  airport: string | null,
  airportName: string | null,
  gateway: string | null,
  gatewayName: string | null,
  transfer: string | null
): KnownPlace {
  return { names, country, metro, airport, airportName, gateway, gatewayName, transfer };
}

export function foldPlace(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function primaryName(label: string): string {
  return foldPlace(label.split(',')[0] ?? label);
}

export function recognizePlace(label: string): KnownPlace | null {
  const primary = primaryName(label);
  if (!primary) return null;
  const hits = KNOWN.filter((item) => item.names.some((name) => foldPlace(name) === primary));
  if (hits.length === 0) return null;
  return hits[0];
}

export function placeCountry(label: string): string | null {
  const known = recognizePlace(label);
  if (known) return known.country;
  const parts = label.split(',').map((part) => part.trim()).filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    const key = countryKey(parts[i]);
    if (key === 'canada' || key === 'united states' || key === 'united kingdom') return key;
    if (COUNTRIES.has(key)) return key;
  }
  return null;
}

export function stopPlaceLabel(stop: Pick<TripStop, 'city' | 'country' | 'destination'>): string {
  const city = stop.city?.trim();
  const country = stop.country?.trim();
  if (city && country) return `${city}, ${englishCountryName(country)}`;
  return englishPlaceLabel((stop.destination || city || country || '').trim());
}

function sameMetro(a: string, b: string): boolean {
  const left = recognizePlace(a);
  const right = recognizePlace(b);
  if (!left || !right) return false;
  return left.metro === right.metro;
}

function legId(fromStopId: string | null, toStopId: string | null): string {
  return `${fromStopId ?? 'home'}→${toStopId ?? 'home'}`;
}

function blankLeg(
  id: string,
  fromLabel: string,
  toLabel: string,
  mode: TravelMode,
  note: string,
  gateway: string | null,
  gatewayName: string | null
): TripLeg {
  const flyGateway = mode === 'fly' ? gateway : null;
  const flyName = mode === 'fly' ? gatewayName : null;
  return {
    id,
    fromLabel,
    toLabel,
    mode,
    gateway: flyGateway,
    gatewayName: flyName,
    note,
    source: 'inferred',
    suggestedMode: mode,
    suggestedNote: note,
    suggestedGateway: gateway,
    suggestedGatewayName: gatewayName,
  };
}

function ferryNote(from: KnownPlace, to: KnownPlace, fromLabel: string, toLabel: string): TripLeg | null {
  const pair = new Set([from.metro, to.metro]);
  if (pair.has('vancouver') && pair.has('victoria')) {
    const towardIsland = to.metro === 'victoria';
    const note = towardIsland
      ? 'BC Ferries Tsawwassen→Swartz Bay'
      : 'BC Ferries Swartz Bay→Tsawwassen';
    return blankLeg('', fromLabel, toLabel, 'ferry', note, to.gateway, to.gatewayName);
  }
  if (pair.has('vancouver') && pair.has('nanaimo')) {
    const towardIsland = to.metro === 'nanaimo';
    const note = towardIsland
      ? 'BC Ferries Horseshoe Bay→Departure Bay'
      : 'BC Ferries Departure Bay→Horseshoe Bay';
    return blankLeg('', fromLabel, toLabel, 'ferry', note, to.gateway, to.gatewayName);
  }
  if (pair.has('vancouver') && pair.has('tofino')) {
    const towardTofino = to.metro === 'tofino';
    const note = towardTofino
      ? 'BC Ferries Horseshoe Bay→Departure Bay, then drive BC-4 W to Tofino'
      : 'Drive to Nanaimo, then BC Ferries Departure Bay→Horseshoe Bay';
    return blankLeg('', fromLabel, toLabel, 'ferry', note, null, null);
  }
  return null;
}

function driveNote(from: KnownPlace, to: KnownPlace, fromLabel: string, toLabel: string): TripLeg | null {
  const island = from.metro === 'victoria' || from.metro === 'nanaimo' || to.metro === 'victoria' || to.metro === 'nanaimo';
  const coast = from.metro === 'tofino' || to.metro === 'tofino';
  if (island && coast) {
    return blankLeg('', fromLabel, toLabel, 'drive', 'Drive BC-1 N then BC-4 W', null, null);
  }
  if (from.metro === to.metro) {
    return blankLeg('', fromLabel, toLabel, 'drive', 'A short drive across the city.', null, null);
  }
  const pair = new Set([from.metro, to.metro]);
  if (pair.has('vancouver') && pair.has('whistler')) {
    return blankLeg('', fromLabel, toLabel, 'drive', 'Drive Sea to Sky Highway to Whistler', null, null);
  }
  if (pair.has('calgary') && pair.has('banff')) {
    return blankLeg('', fromLabel, toLabel, 'drive', 'Drive ~1.5h to Banff', null, null);
  }
  return null;
}

function flyNote(from: KnownPlace | null, to: KnownPlace | null, fromLabel: string, toLabel: string): TripLeg | null {
  const away = to?.gateway && !to.airport ? to : from?.gateway && !from.airport ? from : null;
  if (away?.gateway) {
    const airportSide = away === to ? from : to;
    const code = airportSide?.airport ?? null;
    const gateway = away.gateway;
    if (code && code === gateway) {
      const transfer = away.transfer;
      return blankLeg(
        '',
        fromLabel,
        toLabel,
        'drive',
        transfer ? `Drive. ${transfer}` : 'Drive. The gateway airport is already home.',
        null,
        null
      );
    }
    const gatewayName = away.gatewayName;
    const towardAway = away === to;
    const hop = code ? (towardAway ? `${code}→${gateway}` : `${gateway}→${code}`) : gateway;
    const transfer = away.transfer;
    let note: string;
    if (code && transfer) {
      note = towardAway
        ? `Fly ${hop}, then ${transfer}`
        : `${transfer} to ${gatewayName ?? gateway} (${gateway}), then fly ${hop}`;
    } else if (code) {
      note = `Fly ${hop}`;
    } else {
      note = `Fly into ${gatewayName ?? gateway} (${gateway})`;
    }
    return blankLeg('', fromLabel, toLabel, 'fly', note, gateway, gatewayName);
  }
  if (from?.airport && to?.airport && from.airport !== to.airport && from.country !== to.country) {
    return blankLeg('', fromLabel, toLabel, 'fly', `Fly ${from.airport}→${to.airport}`, to.airport, to.airportName);
  }
  return null;
}

export function suggestBetween(fromLabel: string, toLabel: string, id: string): TripLeg {
  const from = recognizePlace(fromLabel);
  const to = recognizePlace(toLabel);
  if (from && to) {
    const ferry = ferryNote(from, to, fromLabel, toLabel);
    if (ferry) return { ...ferry, id };
    const drive = driveNote(from, to, fromLabel, toLabel);
    if (drive) return { ...drive, id };
    const fly = flyNote(from, to, fromLabel, toLabel);
    if (fly) return { ...fly, id };
  }
  const fromCountry = from?.country ?? placeCountry(fromLabel);
  const toCountry = to?.country ?? placeCountry(toLabel);
  if (fromCountry && toCountry && fromCountry !== toCountry) {
    const fly = flyNote(from, to, fromLabel, toLabel);
    if (fly) return { ...fly, id };
    return blankLeg(id, fromLabel, toLabel, 'fly', 'Fly. Change this if a train or ferry is the real way.', null, null);
  }
  return blankLeg(id, fromLabel, toLabel, 'drive', 'Drive. Switch to Fly if you would rather fly.', null, null);
}

export function deriveTravelScope(input: {
  originLabel: string;
  stops: Pick<TripStop, 'city' | 'country' | 'destination'>[];
  localRange?: 'in-town' | 'day' | 'weekend' | null;
}): TravelScope | null {
  if (input.localRange === 'in-town') return 'local';
  const origin = input.originLabel.trim();
  if (!origin) return null;
  const labels = input.stops.map(stopPlaceLabel).filter(Boolean);
  if (labels.length === 0) return null;
  const home = recognizePlace(origin);
  if (home && labels.every((label) => recognizePlace(label)?.metro === home.metro)) return 'local';
  const homeCountry = labelCountry(origin);
  const stopCountries = labels.map(labelCountry);
  if (homeCountry && stopCountries.every((country) => country === homeCountry)) return 'domestic';
  if (homeCountry && stopCountries.some((country) => country && country !== homeCountry)) return 'international';
  const homeContinent = continentOfPlace(origin);
  const stopContinents = labels.map(continentOfPlace);
  if (homeContinent && stopContinents.some((continent) => continent && continent !== homeContinent)) {
    return 'international';
  }
  if (homeContinent && stopContinents.every((continent) => continent === homeContinent)) return 'domestic';
  return null;
}

type LegPoint = {
  id: string | null;
  label: string;
  lat?: number | null;
  lng?: number | null;
};

function pointCoord(point?: { lat?: number | null; lng?: number | null } | null): { lat: number; lng: number } | null {
  if (!point || typeof point.lat !== 'number' || typeof point.lng !== 'number') return null;
  if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return null;
  return { lat: point.lat, lng: point.lng };
}

function flyIntoAirport(leg: TripLeg): TripLeg {
  if (leg.mode !== 'fly' || leg.gateway) return leg;
  if (sameIslandAirport(leg.fromLabel, leg.toLabel)) return groundInsteadOfSameAirportFlight(leg);
  const airport = airportForLabel(leg.toLabel);
  if (!airport) return leg;
  const note = `Fly into ${airport.name} (${airport.code})`;
  return blankLeg(leg.id, leg.fromLabel, leg.toLabel, 'fly', note, airport.code, airport.name);
}

function groundInsteadOfSameAirportFlight(leg: TripLeg): TripLeg {
  const hop = islandHop(leg.fromLabel, leg.toLabel);
  if (hop?.mode === 'ferry') {
    return blankLeg(leg.id, leg.fromLabel, leg.toLabel, 'ferry', hop.note, null, null);
  }
  return blankLeg(
    leg.id,
    leg.fromLabel,
    leg.toLabel,
    'drive',
    'Drive. Both ends use the same airport.',
    null,
    null
  );
}

/** A drive across water becomes a fast boat or a flight. A flight into an island uses its airport. */
function withWaterCrossing(leg: TripLeg): TripLeg {
  if (sameIslandAirport(leg.fromLabel, leg.toLabel) && leg.mode === 'fly') {
    return groundInsteadOfSameAirportFlight(leg);
  }
  const hop = islandHop(leg.fromLabel, leg.toLabel);
  if (!hop) return flyIntoAirport(leg);
  if (hop.mode === 'ferry') {
    if (leg.mode === 'ferry') return { ...leg, note: leg.note || hop.note, gateway: null, gatewayName: null };
    return blankLeg(leg.id, leg.fromLabel, leg.toLabel, 'ferry', hop.note, null, null);
  }
  if (leg.mode === 'fly' && leg.gateway) return leg;
  return blankLeg(leg.id, leg.fromLabel, leg.toLabel, 'fly', hop.note, hop.gateway, hop.gatewayName);
}

function labelCountry(label: string): string | null {
  const known = placeCountry(label);
  if (known) return known;
  const tail = label.split(',').map((part) => part.trim()).filter(Boolean).pop();
  const key = tail ? countryKey(tail) : '';
  return key || null;
}

function rentalCanCross(fromLabel: string, toLabel: string): boolean {
  const from = labelCountry(fromLabel);
  const to = labelCountry(toLabel);
  if (!from || !to || from === to) return true;
  return RENTAL_BORDERS.some((group) => group.has(from) && group.has(to));
}

function altNote(mode: TravelMode, note: string, fromLabel: string, toLabel: string, km: number, land: boolean): string {
  if (!land || km < ALT_MIN_KM || km > ALT_MAX_KM) return note;
  const from = labelCountry(fromLabel);
  const to = labelCountry(toLabel);
  if (!from || !to || from === to) return note;
  if (mode === 'train' && !/or fly/i.test(note)) return `${note} Or fly.`;
  if (mode === 'fly' && !/or train/i.test(note)) return `${note} Or train.`;
  return note;
}

const NO_TRAIN_COUNTRIES = new Set(['iceland', 'malta', 'cyprus', 'albania']);
const NO_TRAIN_PLACES = new Set(['dubrovnik', 'positano', 'amalfi', 'ravello', 'praiano']);
const BUS_NOT_TRAIN_PAIRS = [
  ['zadar', 'split'],
  ['inverness', 'portree'],
];

function placeKey(label: string): string {
  return foldPlace(label.split(',')[0] ?? label);
}

function noTrainPlace(label: string): boolean {
  if (NO_TRAIN_PLACES.has(placeKey(label))) return true;
  const country = labelCountry(label);
  return Boolean(country && NO_TRAIN_COUNTRIES.has(country));
}

function inHawaii(point: { lat: number; lng: number }): boolean {
  return point.lat >= 18.5 && point.lat <= 22.5 && point.lng >= -161 && point.lng <= -154;
}

function busNotTrainPair(fromLabel: string, toLabel: string): boolean {
  const from = placeKey(fromLabel);
  const to = placeKey(toLabel);
  return BUS_NOT_TRAIN_PAIRS.some(([left, right]) => (from === left && to === right) || (from === right && to === left));
}

function withoutTrain(leg: TripLeg): TripLeg {
  if (leg.mode !== 'train') return leg;
  if (busNotTrainPair(leg.fromLabel, leg.toLabel)) {
    return blankLeg(leg.id, leg.fromLabel, leg.toLabel, 'bus', 'Bus or ferry. There is no train on this leg.', null, null);
  }
  if (!noTrainPlace(leg.fromLabel) && !noTrainPlace(leg.toLabel)) return leg;
  const country = labelCountry(leg.fromLabel) || labelCountry(leg.toLabel);
  if (country && NO_TRAIN_COUNTRIES.has(country)) {
    return blankLeg(leg.id, leg.fromLabel, leg.toLabel, 'drive', 'Drive. There is no train on this leg.', null, null);
  }
  return blankLeg(leg.id, leg.fromLabel, leg.toLabel, 'bus', 'Bus or ferry. There is no train on this leg.', null, null);
}

/** The mode the live site gives today. */
export function liveSiteMode(leg: TripLeg, from?: LegPoint | null, to?: LegPoint | null): TripLeg {
  const acrossWater = withWaterCrossing(leg);
  if (acrossWater.mode === 'fly' || acrossWater.mode === 'ferry') return acrossWater;
  const fromCoord = pointCoord(from);
  const toCoord = pointCoord(to);
  if (acrossWater.mode === 'drive' && shortRailHop(acrossWater.fromLabel, acrossWater.toLabel, fromCoord, toCoord)) {
    return blankLeg(acrossWater.id, acrossWater.fromLabel, acrossWater.toLabel, 'train', 'Train.', null, null);
  }
  if (!groundLegIsImpossible(acrossWater.fromLabel, acrossWater.toLabel, fromCoord, toCoord)) return acrossWater;
  return flyIntoAirport(
    blankLeg(
      acrossWater.id,
      acrossWater.fromLabel,
      acrossWater.toLabel,
      'fly',
      'Fly. Change this if a train or ferry is the real way.',
      null,
      null
    )
  );
}

function crossBorderMode(fromLabel: string, toLabel: string, fromCoord: { lat: number; lng: number }, toCoord: { lat: number; lng: number }): TripLeg {
  const km = distanceKm({ lat: fromCoord.lat, lon: fromCoord.lng }, { lat: toCoord.lat, lon: toCoord.lng });
  const crossing = crossingBetween(fromCoord, toCoord);
  if (crossing === 'unknown') {
    return blankLeg('', fromLabel, toLabel, 'fly', 'Fly. Change this if a train or ferry is the real way.', null, null);
  }
  if (crossing !== 'land') {
    if (crossing === 'water' && km <= FERRY_LEG_KM) {
      return blankLeg('', fromLabel, toLabel, 'ferry', 'Ferry. The way crosses water.', null, null);
    }
    return blankLeg('', fromLabel, toLabel, 'fly', 'Fly. Change this if a train or ferry is the real way.', null, null);
  }
  if (sameRailRegion(fromLabel, toLabel) && km <= RAIL_LEG_KM) {
    const note = altNote('train', 'Train.', fromLabel, toLabel, km, true);
    return blankLeg('', fromLabel, toLabel, 'train', note, null, null);
  }
  if (km <= DRIVE_LEG_KM) {
    if (!rentalCanCross(fromLabel, toLabel)) {
      return blankLeg('', fromLabel, toLabel, 'bus', 'Bus or transfer. A rental car usually cannot cross this border.', null, null);
    }
    return blankLeg('', fromLabel, toLabel, 'drive', 'Drive. Switch to Fly if you would rather fly.', null, null);
  }
  const note = altNote('fly', 'Fly. Change this if a train or ferry is the real way.', fromLabel, toLabel, km, true);
  return blankLeg('', fromLabel, toLabel, 'fly', note, null, null);
}

/** Drive, train, and bus become a flight when the leg is too far or crosses water. */
function withReachableMode(leg: TripLeg, from?: LegPoint | null, to?: LegPoint | null): TripLeg {
  const live = liveSiteMode(leg, from, to);
  const fromCoord = pointCoord(from);
  const toCoord = pointCoord(to);
  if (!fromCoord || !toCoord) return withoutTrain(live);

  const fromCountry = labelCountry(leg.fromLabel);
  const toCountry = labelCountry(leg.toLabel);
  const km = distanceKm({ lat: fromCoord.lat, lon: fromCoord.lng }, { lat: toCoord.lat, lon: toCoord.lng });

  if (fromCountry && toCountry && fromCountry === toCountry) {
    const connected = landmassesConnected(fromCoord, toCoord);
    if (connected === false) {
      if (inHawaii(fromCoord) && inHawaii(toCoord)) {
        return blankLeg(leg.id, leg.fromLabel, leg.toLabel, 'fly', 'Fly. Change this if a train or ferry is the real way.', null, null);
      }
      if (km <= FERRY_LEG_KM) {
        return withoutTrain(blankLeg(leg.id, leg.fromLabel, leg.toLabel, 'ferry', 'Ferry. The way crosses water.', null, null));
      }
      return blankLeg(leg.id, leg.fromLabel, leg.toLabel, 'fly', 'Fly. Change this if a train or ferry is the real way.', null, null);
    }
    return withoutTrain(live);
  }

  if (fromCountry && toCountry && fromCountry !== toCountry) {
    if (crossingBetween(fromCoord, toCoord) === 'unknown') return withoutTrain(live);
    const decided = crossBorderMode(leg.fromLabel, leg.toLabel, fromCoord, toCoord);
    const next = blankLeg(leg.id, leg.fromLabel, leg.toLabel, decided.mode, decided.note, decided.gateway, decided.gatewayName);
    return withoutTrain(next.mode === 'fly' ? flyIntoAirport(next) : next);
  }

  return withoutTrain(live);
}

export function suggestTripLegs(input: {
  originLabel: string;
  originLat?: number | null;
  originLng?: number | null;
  stops: Pick<TripStop, 'id' | 'city' | 'country' | 'destination' | 'lat' | 'lng'>[];
  scope: TravelScope | null;
  returnFrom?: { city: string; country?: string | null; lat?: number | null; lng?: number | null } | null;
}): TripLeg[] {
  // Null means the home city or countries were unknown. It is not a local trip.
  // Phase 2 must call deriveTravelScope again for old rows whose column is still empty.
  if (input.scope === 'local' || input.scope == null) return [];
  const origin = input.originLabel.trim();
  const stops = input.stops.filter((stop) => stopPlaceLabel(stop));
  if (!origin || stops.length === 0) return [];

  const last = stops[stops.length - 1];
  const returnCity = input.returnFrom?.city?.trim() ?? '';
  const returnDiffers =
    Boolean(returnCity) &&
    foldPlace(primaryName(returnCity)) !== foldPlace(primaryName(stopPlaceLabel(last)));
  const returnLabel = returnDiffers
    ? [returnCity, input.returnFrom?.country?.trim()].filter(Boolean).join(', ')
    : '';

  const points: LegPoint[] = [
    { id: null, label: origin, lat: input.originLat, lng: input.originLng },
    ...stops.map((stop) => ({ id: stop.id, label: stopPlaceLabel(stop), lat: stop.lat, lng: stop.lng })),
    ...(returnDiffers
      ? [{ id: 'return', label: returnLabel, lat: input.returnFrom?.lat, lng: input.returnFrom?.lng }]
      : []),
    { id: null, label: origin, lat: input.originLat, lng: input.originLng },
  ];

  const legs: TripLeg[] = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const from = points[i];
    const to = points[i + 1];
    if (sameMetro(from.label, to.label) || foldPlace(primaryName(from.label)) === foldPlace(primaryName(to.label))) {
      continue;
    }
    const suggested = suggestBetween(from.label, to.label, legId(from.id, to.id));
    legs.push(withReachableMode(suggested, from, to));
  }
  return legs.flatMap(expandIslandFlight).flatMap((leg) => expandAirportGateway(leg, points));
}

/** A flight that starts or ends on an island with no airport goes boat, then fly. */
function expandIslandFlight(leg: TripLeg): TripLeg[] {
  if (leg.mode !== 'fly') return [leg];
  const fromGate = islandGateway(leg.fromLabel);
  const toGate = islandGateway(leg.toLabel);
  if (fromGate && !toGate) {
    const [fromId, toId] = leg.id.split('→');
    const portId = `port:${fromId || 'home'}`;
    const toCode = airportForLabel(leg.toLabel)?.code || leg.gateway;
    return [
      blankLeg(`${fromId}→${portId}`, leg.fromLabel, fromGate.portLabel, 'ferry', `Fast boat to ${fromGate.port}`, null, null),
      blankLeg(
        `${portId}→${toId}`,
        fromGate.airportLabel,
        leg.toLabel,
        'fly',
        toCode ? `Fly ${fromGate.airportCode}→${toCode}` : `Fly from ${fromGate.airportCity} (${fromGate.airportCode})`,
        toCode,
        airportForLabel(leg.toLabel)?.name || leg.gatewayName
      ),
    ];
  }
  if (toGate && !fromGate) {
    const [fromId, toId] = leg.id.split('→');
    const portId = `port:${toId || 'home'}`;
    const fromCode = airportForLabel(leg.fromLabel)?.code;
    return [
      blankLeg(
        `${fromId}→${portId}`,
        leg.fromLabel,
        toGate.airportLabel,
        'fly',
        fromCode ? `Fly ${fromCode}→${toGate.airportCode}` : `Fly into ${toGate.airportCity} (${toGate.airportCode})`,
        toGate.airportCode,
        toGate.airportCity
      ),
      blankLeg(`${portId}→${toId}`, toGate.portLabel, leg.toLabel, 'ferry', `Fast boat from ${toGate.port}`, null, null),
    ];
  }
  return [leg];
}

function gatewayForPlace(
  label: string,
  point?: LegPoint | null
): { code: string; city: string; label: string } | null {
  if (ownAirportCode(label)) return null;
  const known = recognizePlace(label);
  const country = placeCountry(label);
  const countryName = label.split(',').slice(1).join(',').trim() || known?.country || '';
  if (known?.gateway) {
    const city = known.gatewayName || known.gateway;
    return {
      code: known.gateway,
      city,
      label: countryName ? `${city}, ${countryName}` : city,
    };
  }
  const coord = pointCoord(point);
  if (!coord) return null;
  const near = nearbyMajorAirport(coord.lat, coord.lng, country);
  if (!near) return null;
  return {
    code: near.code,
    city: near.city,
    label: `${near.city}, ${countryName || near.country}`,
  };
}

function airportPoint(code: string | null | undefined, label: string): LegPoint {
  const local = code ? AIRPORT_COORDS[code] : null;
  if (local) return { id: null, label, lat: local.lat, lng: local.lng };
  const listed = code ? installedCities().find((city) => city.code === code) : null;
  return { id: null, label, lat: listed?.lat ?? null, lng: listed?.lon ?? null };
}

function groundFromAirport(
  fromLabel: string,
  toLabel: string,
  from?: LegPoint | null,
  to?: LegPoint | null
): TravelMode | null {
  const fromIsland = lookupIslandPlace(fromLabel);
  const toIsland = lookupIslandPlace(toLabel);
  if ((fromIsland || toIsland) && fromIsland?.island !== toIsland?.island) return null;
  const suggested = suggestBetween(fromLabel, toLabel, '');
  const decided = withReachableMode(suggested, from, to);
  if (decided.mode === 'train' || decided.mode === 'drive' || decided.mode === 'bus' || decided.mode === 'ferry') {
    return decided.mode;
  }
  return null;
}

/** A flight into a town with no airport uses a nearby major airport, then a ground leg. */
function expandAirportGateway(leg: TripLeg, points: LegPoint[]): TripLeg[] {
  if (leg.mode !== 'fly') return [leg];
  if (islandGateway(leg.fromLabel) || islandGateway(leg.toLabel)) return [leg];
  const fromPoint = points.find((point) => point.label === leg.fromLabel) ?? null;
  const toPoint = points.find((point) => point.label === leg.toLabel) ?? null;
  const fromGate = gatewayForPlace(leg.fromLabel, fromPoint);
  const toGate = gatewayForPlace(leg.toLabel, toPoint);
  if (!fromGate && !toGate) {
    if (leg.gateway) return [leg];
    const [, toId] = leg.id.split('→');
    const goingHome = toId === 'home' || toId === 'return';
    const own = goingHome ? ownAirportCode(leg.fromLabel) : ownAirportCode(leg.toLabel);
    if (!own) return [leg];
    return [
      blankLeg(
        leg.id,
        leg.fromLabel,
        leg.toLabel,
        'fly',
        leg.note || `Fly into ${own}`,
        own,
        leg.gatewayName
      ),
    ];
  }

  const [fromId, toId] = leg.id.split('→');
  const legs: TripLeg[] = [];
  let flyFrom = leg.fromLabel;
  let flyFromId = fromId;
  if (fromGate) {
    const gateId = `gate:${fromId || 'home'}`;
    const mode = groundFromAirport(leg.fromLabel, fromGate.label, fromPoint, airportPoint(fromGate.code, fromGate.label));
    if (mode) {
      legs.push(
        blankLeg(
          `${fromId}→${gateId}`,
          leg.fromLabel,
          fromGate.label,
          mode,
          mode === 'train'
            ? `Train to ${fromGate.city} (${fromGate.code}).`
            : mode === 'bus'
              ? `Bus or transfer to ${fromGate.city} (${fromGate.code}).`
              : `Drive to ${fromGate.city} (${fromGate.code}).`,
          null,
          null
        )
      );
      flyFrom = fromGate.label;
      flyFromId = gateId;
    }
  }
  const flyTo = toGate ? toGate.label : leg.toLabel;
  const flyToId = toGate ? `gate:${toId || 'home'}` : toId;
  const arriveCode = toGate?.code || ownAirportCode(leg.toLabel) || leg.gateway;
  const leaveCode = fromGate?.code || ownAirportCode(leg.fromLabel);
  const goingHome = toId === 'home' || toId === 'return';
  const gateway = goingHome ? leaveCode || null : arriveCode || null;
  const gatewayName = goingHome
    ? fromGate?.city || leg.gatewayName
    : toGate?.city || leg.gatewayName;
  legs.push(
    blankLeg(
      `${flyFromId}→${flyToId}`,
      flyFrom,
      flyTo,
      'fly',
      arriveCode
        ? `Fly ${leaveCode ? `${leaveCode}→` : ''}${arriveCode}`
        : leg.note,
      gateway,
      gatewayName
    )
  );
  if (toGate) {
    const mode = groundFromAirport(toGate.label, leg.toLabel, airportPoint(toGate.code, toGate.label), toPoint);
    if (mode) {
      legs.push(
        blankLeg(
          `${flyToId}→${toId}`,
          toGate.label,
          leg.toLabel,
          mode,
          mode === 'train'
            ? `Train from ${toGate.city} (${toGate.code}).`
            : mode === 'bus'
              ? `Bus or transfer from ${toGate.city} (${toGate.code}).`
              : `Drive from ${toGate.city} (${toGate.code}).`,
          null,
          null
        )
      );
    }
  }
  return legs;
}

function isMode(value: unknown): value is TravelMode {
  return value === 'fly' || value === 'ferry' || value === 'drive' || value === 'train' || value === 'bus';
}

export function parseStoredLegs(raw: unknown): TripLeg[] | null {
  if (!Array.isArray(raw)) return null;
  const legs: TripLeg[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const id = typeof row.id === 'string' ? row.id : '';
    const fromLabel = typeof row.fromLabel === 'string' ? row.fromLabel : '';
    const toLabel = typeof row.toLabel === 'string' ? row.toLabel : '';
    if (!id || !fromLabel || !toLabel || !isMode(row.mode) || !isMode(row.suggestedMode)) continue;
    const note = typeof row.note === 'string' ? row.note : '';
    const suggestedNote = typeof row.suggestedNote === 'string' ? row.suggestedNote : note;
    legs.push({
      id,
      fromLabel,
      toLabel,
      mode: row.mode,
      gateway: typeof row.gateway === 'string' ? row.gateway : null,
      gatewayName: typeof row.gatewayName === 'string' ? row.gatewayName : null,
      note,
      source: row.source === 'user' ? 'user' : 'inferred',
      suggestedMode: row.suggestedMode,
      suggestedNote,
      suggestedGateway: typeof row.suggestedGateway === 'string' ? row.suggestedGateway : null,
      suggestedGatewayName: typeof row.suggestedGatewayName === 'string' ? row.suggestedGatewayName : null,
    });
  }
  return legs;
}

/** Keep a saved override when the same leg is still on the trip. An impossible drive does not stick. */
export function mergeLegOverrides(
  suggested: TripLeg[],
  stored: TripLeg[] | null,
  points?: LegPoint[]
): TripLeg[] {
  if (!stored?.length) return suggested;
  return suggested.map((leg) => {
    const previous = stored.find((item) => item.id === leg.id && item.source === 'user');
    if (!previous) return leg;
    if (previous.mode !== 'fly' && previous.mode !== 'ferry') {
      const from = points?.find((point) => point.label === leg.fromLabel);
      const to = points?.find((point) => point.label === leg.toLabel);
      const fromCoord = pointCoord(from);
      const toCoord = pointCoord(to);
      if (
        islandHop(leg.fromLabel, leg.toLabel) ||
        groundLegIsImpossible(leg.fromLabel, leg.toLabel, fromCoord, toCoord) ||
        landmassesConnected(fromCoord, toCoord) === false
      ) {
        return leg;
      }
    }
    if (previous.mode === 'fly' && sameIslandAirport(leg.fromLabel, leg.toLabel)) {
      return groundInsteadOfSameAirportFlight(leg);
    }
    if (previous.mode === leg.suggestedMode) return leg;
    return {
      ...leg,
      mode: previous.mode,
      note: previous.note,
      gateway: previous.mode === 'fly' ? previous.gateway ?? leg.suggestedGateway : null,
      gatewayName: previous.mode === 'fly' ? previous.gatewayName ?? leg.suggestedGatewayName : null,
      source: 'user',
    };
  });
}

export function legWithMode(leg: TripLeg, mode: TravelMode): TripLeg {
  const hop = islandHop(leg.fromLabel, leg.toLabel);
  if (mode === 'fly' && sameIslandAirport(leg.fromLabel, leg.toLabel)) {
    return { ...groundInsteadOfSameAirportFlight(leg), source: 'user' };
  }
  if (hop && mode !== 'fly' && mode !== 'ferry') {
    mode = hop.mode;
  } else if (mode !== 'fly' && mode !== 'ferry' && groundLegIsImpossible(leg.fromLabel, leg.toLabel)) {
    mode = 'fly';
  }
  if (mode === leg.suggestedMode) {
    return {
      ...leg,
      mode,
      note: leg.suggestedNote,
      gateway: mode === 'fly' ? leg.suggestedGateway : null,
      gatewayName: mode === 'fly' ? leg.suggestedGatewayName : null,
      source: 'user',
    };
  }
  if (mode === 'fly') {
    const gateway = leg.suggestedGateway;
    const gatewayName = leg.suggestedGatewayName;
    const note = gateway
      ? `Fly via ${gatewayName ? `${gatewayName} (${gateway})` : gateway}`
      : 'Fly. Pick the airport when you book.';
    return { ...leg, mode, note, gateway, gatewayName, source: 'user' };
  }
  const note =
    mode === 'ferry' ? 'Ferry.' : mode === 'drive' ? 'Drive.' : mode === 'train' ? 'Train.' : 'Bus.';
  return { ...leg, mode, note, gateway: null, gatewayName: null, source: 'user' };
}

export function resolveTripContext(input: {
  originLabel?: string | null;
  originCountry?: string | null;
  originLat?: number | null;
  originLng?: number | null;
  stops: Pick<TripStop, 'id' | 'city' | 'country' | 'destination' | 'lat' | 'lng'>[];
  localRange?: 'in-town' | 'day' | 'weekend' | null;
  storedLegs?: unknown;
  returnFrom?: { city: string; country?: string | null; lat?: number | null; lng?: number | null } | null;
}): TripContext {
  const originLabel = input.originLabel?.trim() ?? '';
  const scope = deriveTravelScope({
    originLabel,
    stops: input.stops,
    localRange: input.localRange,
  });
  const suggested = suggestTripLegs({
    originLabel,
    originLat: input.originLat,
    originLng: input.originLng,
    stops: input.stops,
    scope,
    returnFrom: input.returnFrom,
  });
  const lastStop = input.stops[input.stops.length - 1];
  const returnCity = input.returnFrom?.city?.trim() ?? '';
  const returnDiffers =
    Boolean(returnCity) &&
    lastStop &&
    foldPlace(primaryName(returnCity)) !== foldPlace(primaryName(stopPlaceLabel(lastStop)));
  const points: LegPoint[] = [
    { id: null, label: originLabel, lat: input.originLat, lng: input.originLng },
    ...input.stops.map((stop) => ({
      id: stop.id,
      label: stopPlaceLabel(stop),
      lat: stop.lat,
      lng: stop.lng,
    })),
    ...(returnDiffers
      ? [{
          id: 'return',
          label: [returnCity, input.returnFrom?.country?.trim()].filter(Boolean).join(', '),
          lat: input.returnFrom?.lat,
          lng: input.returnFrom?.lng,
        }]
      : []),
  ];
  return {
    scope,
    legs: mergeLegOverrides(suggested, parseStoredLegs(input.storedLegs), points).flatMap((leg) =>
      expandAirportGateway(leg, points)
    ),
    originLabel,
    originCountry: input.originCountry?.trim() || placeCountry(originLabel),
  };
}

export function tripContextColumns(input: {
  origin: HomePlace | null;
  stops: Pick<TripStop, 'id' | 'city' | 'country' | 'destination' | 'lat' | 'lng'>[];
  localRange?: 'in-town' | 'day' | 'weekend' | null;
  returnFrom?: { city: string; country?: string | null; lat?: number | null; lng?: number | null } | null;
}): Record<string, unknown> {
  const originLabel = input.origin?.city?.trim() ?? '';
  const context = resolveTripContext({
    originLabel,
    originCountry: input.origin?.country,
    originLat: input.origin?.lat,
    originLng: input.origin?.lng,
    stops: input.stops,
    localRange: input.localRange,
    returnFrom: input.returnFrom,
  });
  return {
    origin_city: originLabel || null,
    origin_lat: input.origin?.lat ?? null,
    origin_lng: input.origin?.lng ?? null,
    origin_country: context.originCountry,
    travel_scope: context.scope,
    legs: context.legs,
  };
}

const CONTEXT_KEYS = ['origin_city', 'origin_lat', 'origin_lng', 'origin_country', 'travel_scope', 'legs'] as const;

export function isMissingColumnError(error: { message?: string; code?: string } | null | undefined): boolean {
  if (!error) return false;
  const message = error.message ?? '';
  return error.code === 'PGRST204' || /schema cache|could not find the|column .* does not exist/i.test(message);
}

const HOME_COLUMNS = ['home_city', 'home_lat', 'home_lng', 'home_country'] as const;

/** True only when PostgREST or Postgres says a home_* profile column is missing. */
export function isMissingHomeColumnError(error: { message?: string; code?: string } | null | undefined): boolean {
  if (!isMissingColumnError(error)) return false;
  const message = error?.message ?? '';
  const named = message.match(/['"](home_(?:city|lat|lng|country))['"]/i)?.[1]
    ?? message.match(/\bcolumn\s+(home_(?:city|lat|lng|country))\b/i)?.[1];
  if (!named) return false;
  return (HOME_COLUMNS as readonly string[]).includes(named.toLowerCase());
}

export function omitTripContextColumns<T extends Record<string, unknown>>(row: T): T {
  const next = { ...row };
  for (const key of CONTEXT_KEYS) delete next[key];
  return next;
}

export function isTravelScope(value: unknown): value is TravelScope {
  return value === 'local' || value === 'domestic' || value === 'international';
}

export async function insertTripRow(
  supabase: { from: (table: string) => { insert: (row: Record<string, unknown>) => { select: () => { single: () => Promise<{ data: Record<string, unknown> | null; error: { message?: string; code?: string } | null }> } } } },
  row: Record<string, unknown>
): Promise<{ data: Record<string, unknown> | null; error: { message?: string; code?: string } | null }> {
  const first = await supabase.from('trips').insert(row).select().single();
  if (!first.error || !isMissingColumnError(first.error)) return first;
  return supabase.from('trips').insert(omitTripContextColumns(row)).select().single();
}
