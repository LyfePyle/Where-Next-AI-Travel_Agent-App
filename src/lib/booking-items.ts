/**
 * Rows for the Bookings tab.
 *
 * Travel rows follow each leg: a flight only when that leg is Fly, a plain
 * BC Ferries link when it is Ferry, and a Carla car row when a Drive starts
 * at a stop. A drive that starts at home is their own car.
 * Travel insurance is one World Nomads row per trip. A local
 * trip has no hotel row. A block becomes an activity row only when it is
 * marked book_ahead. Plans written before that flag use a small rule: a hike,
 * walk, viewpoint, or park stays off the list, and a tour, garden, or hot
 * spring stays on, until that day is generated again.
 */

import { displayPlaceName } from '@/lib/book-offers';
import { airportCityName, knownAirportCode } from '@/lib/flight-airports';
import { staySearchPlace } from '@/lib/stay-gateway';
import { airportForLabel, islandGateway, islandHop, lookupIslandPlace } from '@/lib/island-places';
import { stayLocalChecklist, type LocalRange } from '@/lib/stay-local';
import { continentOfPlace } from '@/lib/travel-reach';
import { distanceKm } from '@/lib/geocode-place';
import { recognizePlace, resolveTripContext, type TripLeg } from '@/lib/trip-context';
import { formatTripDate, nightsBetween } from '@/lib/trip-stops';
import type { BlockBooking } from '@/types/itinerary';
import type { TripStop } from '@/types/trip';

const MEAL =
  /\b(dinner|lunch|breakfast|brunch|supper|restaurant)s?\b/i;

/** Untagged blocks. A hike or a park is free until the day is generated again. */
const FREE_UNTAGGED =
  /\b(hikes?|hiking|walks?|walking|strolls?|viewpoints?|parks?|beaches?|trails?|lookouts?)\b/i;

/** Untagged blocks that still need a booking row. Ferry is a leg, not an activity. */
const PAID_UNTAGGED =
  /\b(tours?|tickets?|cable\s*cars?|gondolas?|funiculars?|cogwheels?|cog railways?|class(?:es)?|lessons?|workshops?|guided|museums?|cruises?|excursions?|admissions?|safaris?|concerts?|climbs?|climbing|tastings?|gardens?|hot\s*springs?)\b|\bteas?\b/i;

const UUID =
  '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';

const ITEM_KEY = new RegExp(
  `^(stay:[A-Za-z0-9_-]{1,80}|flights(?::[A-Za-z0-9_-]{1,80})?|ferry:[A-Za-z0-9_-]{1,80}|car:[A-Za-z0-9_-]{1,80}|train:[A-Za-z0-9_-]{1,80}|activity:[A-Za-z0-9_-]{1,80}:[A-Za-z0-9_-]{1,80}|insurance|prep:[a-z0-9-]{1,40}|custom:${UUID})$`
);

/** Schedule lookup only. Where Next does not earn a commission on this link. */
export const BC_FERRIES_URL = 'https://www.bcferries.com/';

export type BookingStatus = 'to_book' | 'booked' | 'done';
export type BookingKind = 'stay' | 'flights' | 'ferry' | 'car' | 'train' | 'insurance' | 'activity' | 'custom';
export type BookingLink = 'hotels' | 'flights' | 'tours' | 'ferry' | 'cars' | 'insurance';

export interface ItineraryDayInput {
  id: string;
  stop_id: string;
  day_index: number;
  date?: string | null;
  blocks: Array<{
    id: string;
    title: string;
    description?: string;
    booking?: BlockBooking;
    cost_hint?: string;
  }>;
}

export interface SavedBooking {
  item_key: string;
  status: BookingStatus;
  title?: string | null;
  day_label?: string | null;
  file_name?: string | null;
  signed_url?: string | null;
}

export interface BookingListItem {
  itemKey: string;
  kind: BookingKind;
  title: string;
  subtitle: string;
  destination: string;
  startDate?: string;
  endDate?: string;
  adults: number;
  origin?: string;
  /** Airport you fly home from on an open-jaw search. */
  returnFrom?: string;
  /** roundtrip | openjaw | oneway. Flight rows only. */
  flightTrip?: 'roundtrip' | 'openjaw' | 'oneway';
  link: BookingLink | null;
  /** Set for a ferry row. This is not an affiliate link. */
  href?: string | null;
  /** Set on a custom row when the person typed a day. */
  dayLabel?: string | null;
  status: 'to_book' | 'booked';
  fileName: string | null;
  signedUrl: string | null;
  /** Stay this row belongs to. */
  stopId?: string | null;
  /** Ends of a flight, car, or ferry row. */
  legFromId?: string | null;
  legToId?: string | null;
  /** Set when a booked row's dates no longer match the plan. Nothing is cancelled. */
  dateNote?: string | null;
  /** Domestic or regional flight inside Asia. Aviasales is the first Find option. */
  asiaRegional?: boolean;
}

const STANDARD_PREP: { itemKey: string; label: string }[] = [
  { itemKey: 'prep:passport', label: 'Check passport expiry (6 months from travel)' },
  { itemKey: 'prep:insurance', label: 'Arrange travel insurance' },
  { itemKey: 'prep:visa', label: 'Check visa requirements' },
  { itemKey: 'prep:bank', label: 'Notify bank of travel dates' },
  { itemKey: 'prep:adaptor', label: 'Pack travel adaptor / charger' },
  { itemKey: 'prep:maps', label: 'Download offline maps' },
];

const PREP_KEY_BY_LABEL: Record<string, string> = {
  'Check passport expiry (6 months from travel)': 'prep:passport',
  'Arrange travel insurance': 'prep:insurance',
  'Check visa requirements': 'prep:visa',
  'Notify bank of travel dates': 'prep:bank',
  'Pack travel adaptor / charger': 'prep:adaptor',
  'Download offline maps': 'prep:maps',
  'Book airport transfer': 'prep:transfer',
};

export function blockNeedsBooking(block: {
  title: string;
  description?: string;
  booking?: BlockBooking | string;
}): boolean {
  if (block.booking === 'book_ahead') return true;
  if (block.booking === 'free' || block.booking === 'pay_on_arrival') return false;
  const text = `${block.title} ${block.description ?? ''}`.replace(/\s+/g, ' ').trim();
  if (!text) return false;
  if (MEAL.test(text)) return false;
  if (FREE_UNTAGGED.test(text)) return false;
  return PAID_UNTAGGED.test(text);
}

export function isBookableOuting(title: string, description = ''): boolean {
  return blockNeedsBooking({ title, description });
}

export function isAllowedItemKey(itemKey: string): boolean {
  return ITEM_KEY.test(itemKey);
}

export function prepChecklist(options: {
  stayLocal?: LocalRange | null;
  originCountry?: string | null;
  destinationCountry?: string | null;
}): { itemKey: string; label: string }[] {
  if (!options.stayLocal) return STANDARD_PREP;
  const labels = stayLocalChecklist(
    options.stayLocal,
    options.originCountry,
    options.destinationCountry
  );
  return labels.flatMap((label) => {
    const itemKey = PREP_KEY_BY_LABEL[label];
    return itemKey ? [{ itemKey, label }] : [];
  });
}

function stopNights(stop: TripStop): number {
  if (typeof stop.nights === 'number' && stop.nights > 0) return Math.round(stop.nights);
  if (stop.startDate && stop.endDate) return nightsBetween(stop.startDate, stop.endDate);
  return 0;
}

function dateRange(start?: string, end?: string): string {
  if (!start || !end) return '';
  const opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
  return `${formatTripDate(start, opts)} \u2013 ${formatTripDate(end, opts)}`;
}

function travellersLabel(adults: number, kids: number): string {
  const adultCount = Math.max(1, adults);
  const parts = [`${adultCount} adult${adultCount === 1 ? '' : 's'}`];
  if (kids > 0) parts.push(`${kids} ${kids === 1 ? 'child' : 'children'}`);
  return parts.join(', ');
}

function blankItem(
  partial: Omit<BookingListItem, 'status' | 'fileName' | 'signedUrl' | 'dateNote'>
): BookingListItem {
  return {
    ...partial,
    href: partial.href ?? null,
    status: 'to_book',
    fileName: null,
    signedUrl: null,
    dateNote: null,
  };
}

const BOOKED_STAMP = /^wn:(\d{4}-\d{2}-\d{2})\|(\d{4}-\d{2}-\d{2})$/;

export function bookedDateStamp(start?: string, end?: string): string | null {
  if (!start || !/^\d{4}-\d{2}-\d{2}$/.test(start)) return null;
  const finish = end && /^\d{4}-\d{2}-\d{2}$/.test(end) ? end : start;
  return `wn:${start}|${finish}`;
}

function dayMonth(iso: string): string {
  const date = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function compactDateSpan(start: string, end: string): string {
  const left = dayMonth(start);
  const right = dayMonth(end || start);
  if (left === right) return left;
  const [leftDay, leftMonth] = left.split(' ');
  const [, rightMonth] = right.split(' ');
  if (leftMonth && leftMonth === rightMonth) return `${leftDay}–${right}`;
  return `${left}–${right}`;
}

export function dateDriftNote(item: BookingListItem, saved?: SavedBooking): string | null {
  if (!saved || saved.status !== 'booked' || !saved.day_label) return null;
  const match = saved.day_label.trim().match(BOOKED_STAMP);
  if (!match) return null;
  const planStart = item.startDate;
  const planEnd = item.endDate || item.startDate;
  if (!planStart || (planStart === match[1] && (planEnd || planStart) === match[2])) return null;
  const check = item.kind === 'stay' ? 'your hotel' : 'this booking';
  return `Booked for ${compactDateSpan(match[1], match[2])}; plan now says ${compactDateSpan(planStart, planEnd || planStart)}. Check with ${check}.`;
}

export function bookingIsForStop(item: BookingListItem, stopId: string): boolean {
  if (item.kind === 'stay') return item.stopId === stopId || item.itemKey === `stay:${stopId}`;
  if (item.kind !== 'flights' && item.kind !== 'car' && item.kind !== 'ferry' && item.kind !== 'train') return false;
  return item.legFromId === stopId || item.legToId === stopId;
}

function safeLegToken(id: string): string {
  return id.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'leg';
}

function shortPlace(label: string): string {
  return label.split(',')[0]?.trim() || label.trim();
}

/** A drive out of the home city uses the traveller's own car. */
function driveStartsAtHome(fromLabel: string, origin?: string): boolean {
  const home = shortPlace(origin ?? '').toLowerCase();
  const from = shortPlace(fromLabel).toLowerCase();
  return Boolean(home && from && home === from);
}

function stopIdFromLegEnd(id: string | null): string | null {
  if (!id || id === 'home' || id === 'return') return null;
  return id.replace(/^(gate|port):/, '') || null;
}

function stopById(stops: TripStop[], id: string | null): TripStop | undefined {
  const stopId = stopIdFromLegEnd(id);
  if (!stopId) return undefined;
  return stops.find((stop) => stop.id === stopId);
}

function legTravelRaw(leg: TripLeg, stops: TripStop[]): string {
  const parts = leg.id.split('→');
  const to = stopById(stops, parts[1] ?? null);
  const from = stopById(stops, parts[0] ?? null);
  if (parts[1] === 'return') return from?.endDate || '';
  if (parts[0] === 'return') return stops[stops.length - 1]?.endDate || '';
  // A gateway id is the same town's airport hop. Leaving for that airport
  // happens on checkout day, not the day the stay starts.
  if ((parts[1] || '').startsWith('gate:')) return from?.endDate || to?.endDate || '';
  return to?.startDate || from?.endDate || '';
}

/** The day you drive that leg, not the whole trip. */
function legTravelDate(leg: TripLeg, stops: TripStop[]): string {
  const raw = legTravelRaw(leg, stops);
  if (!raw) return '';
  return formatTripDate(raw, { day: 'numeric', month: 'short', year: 'numeric' });
}

function legRoute(leg: TripLeg, stops: TripStop[]): string {
  const route = `${shortPlace(leg.fromLabel)} → ${shortPlace(leg.toLabel)}`;
  const when = legTravelDate(leg, stops);
  return [route, when].filter(Boolean).join(' · ');
}

function airportCodeForLegEnd(label: string, gateway?: string | null): string {
  return (gateway || knownAirportCode(label) || '').toUpperCase();
}

function airportLabel(code: string, fallback: string): string {
  if (!code) return fallback;
  const city = airportCityName(code);
  return city && city !== code ? `${city} (${code})` : code;
}

function flightCopy(leg: TripLeg): { title: string; destination: string; origin: string } {
  const to = recognizePlace(leg.toLabel);
  const from = recognizePlace(leg.fromLabel);
  const known = airportForLabel(leg.toLabel);
  const code = leg.gateway || known?.code || knownAirportCode(leg.toLabel) || null;
  const city = leg.gatewayName || known?.name || (code ? airportCityName(code) : null);
  const toName = shortPlace(leg.toLabel);
  const fromCode = airportCodeForLegEnd(leg.fromLabel, null) || knownAirportCode(leg.fromLabel) || '';
  const airport = city && code ? `${city} (${code})` : city || code || '';
  const origin = fromCode || shortPlace(leg.fromLabel);
  if (airport && to && !to.airport) {
    return { title: `Flights to ${airport} for ${toName}`, destination: code || city || '', origin };
  }
  if (airport && from && !from.airport) {
    return { title: `Flights from ${airport}`, destination: code || city || '', origin };
  }
  if (airport) {
    return { title: `Flights to ${airport}`, destination: code || city || '', origin };
  }
  if (to?.airportName && to.airport) {
    return {
      title: `Flights to ${to.airportName} (${to.airport})`,
      destination: to.airport,
      origin,
    };
  }
  if (/park/i.test(toName)) {
    return { title: `Flights for ${toName}`, destination: '', origin };
  }
  return { title: `Flights to ${toName}`, destination: code || '', origin: /^[A-Z]{3}$/.test(origin) ? origin : '' };
}

function homeLeg(leg: TripLeg): boolean {
  const [from, to] = leg.id.split('→');
  return from === 'home' || to === 'home' || from === 'return' || to === 'return';
}

function isAsiaRegionalFlight(leg: TripLeg): boolean {
  if (homeLeg(leg)) return false;
  return continentOfPlace(leg.fromLabel) === 'asia' && continentOfPlace(leg.toLabel) === 'asia';
}

function hopKm(leg: TripLeg, stops: TripStop[]): number | null {
  const fromStop = stops.find((stop) => leg.fromLabel.startsWith(stop.city || stop.destination.split(',')[0] || ''));
  const toStop = stops.find((stop) => leg.toLabel.startsWith(stop.city || stop.destination.split(',')[0] || ''));
  const fromPlace = lookupIslandPlace(leg.fromLabel);
  const toPlace = lookupIslandPlace(leg.toLabel);
  const from = fromStop && typeof fromStop.lat === 'number' && typeof fromStop.lng === 'number'
    ? { lat: fromStop.lat, lon: fromStop.lng }
    : fromPlace
      ? { lat: fromPlace.lat, lon: fromPlace.lng }
      : null;
  const to = toStop && typeof toStop.lat === 'number' && typeof toStop.lng === 'number'
    ? { lat: toStop.lat, lon: toStop.lng }
    : toPlace
      ? { lat: toPlace.lat, lon: toPlace.lng }
      : null;
  if (!from || !to) return null;
  return distanceKm(from, to);
}

/** Bali and nearby Asia hops are a driver or Grab, not a rental car. */
function privateDriverHop(leg: TripLeg, stops: TripStop[]): boolean {
  if (continentOfPlace(leg.fromLabel) !== 'asia' || continentOfPlace(leg.toLabel) !== 'asia') return false;
  const km = hopKm(leg, stops);
  return km != null && km <= 120;
}

function boatSearchPlace(leg: TripLeg): string {
  const fromGate = islandGateway(leg.fromLabel);
  const toGate = islandGateway(leg.toLabel);
  const port = toGate?.port || fromGate?.port || '';
  const island = islandGateway(leg.toLabel) ? shortPlace(leg.toLabel) : shortPlace(leg.fromLabel);
  return [port, island, 'fast boat'].filter(Boolean).join(' ');
}

export function deriveBookingItems(input: {
  stops: TripStop[];
  days: ItineraryDayInput[];
  adults: number;
  kids: number;
  origin?: string;
  originLat?: number | null;
  originLng?: number | null;
  stayLocal?: LocalRange | null;
  /** Saved leg overrides. A blank travel scope is derived here, not treated as local. */
  storedLegs?: unknown;
  returnFrom?: { city: string; country?: string | null; lat?: number | null; lng?: number | null } | null;
}): BookingListItem[] {
  const adults = Math.max(1, input.adults || 1);
  const kids = Math.max(0, input.kids || 0);
  const who = travellersLabel(adults, kids);
  const items: BookingListItem[] = [];
  const context = resolveTripContext({
    originLabel: input.origin ?? '',
    originLat: input.originLat,
    originLng: input.originLng,
    stops: input.stops,
    localRange: input.stayLocal ?? null,
    storedLegs: input.storedLegs,
    returnFrom: input.returnFrom,
  });
  const local = context.scope === 'local';
  const first = input.stops[0];
  const last = input.stops[input.stops.length - 1];
  const tripDates = first
    ? dateRange(first.startDate, last?.endDate || first.endDate)
    : '';

  let flyCount = 0;
  const pushedLegs = new Set<string>();
  const homeFlights: TripLeg[] = [];

  const flightEnds = (leg: TripLeg): { origin: string; destination: string } => {
    const [, rawTo] = leg.id.split('→');
    const goingHome = rawTo === 'home';
    if (goingHome) {
      return {
        origin: (leg.gateway || knownAirportCode(leg.fromLabel) || '').toUpperCase(),
        destination: (knownAirportCode(leg.toLabel) || knownAirportCode(input.origin || '') || '').toUpperCase(),
      };
    }
    return {
      origin: (knownAirportCode(leg.fromLabel) || '').toUpperCase(),
      destination: (leg.gateway || knownAirportCode(leg.toLabel) || '').toUpperCase(),
    };
  };

  const pushOneWayFlight = (leg: TripLeg, itemKey?: string) => {
    const copy = flightCopy(leg);
    const ends = flightEnds(leg);
    const travelDay = legTravelRaw(leg, input.stops) || undefined;
    const [rawFrom, rawTo] = leg.id.split('→');
    const legFromId = stopIdFromLegEnd(rawFrom ?? null);
    const legToId = stopIdFromLegEnd(rawTo ?? null);
    items.push(
      blankItem({
        itemKey: itemKey ?? `flights:${safeLegToken(leg.id)}`,
        kind: 'flights',
        title: copy.title,
        subtitle: [legRoute(leg, input.stops), /via Denpasar/i.test(leg.note) ? leg.note : '']
          .filter(Boolean)
          .join(' · '),
        destination: ends.destination,
        startDate: travelDay,
        endDate: travelDay,
        adults,
        origin: ends.origin,
        flightTrip: 'oneway',
        link: 'flights',
        legFromId,
        legToId,
        asiaRegional: isAsiaRegionalFlight(leg),
      })
    );
    flyCount += 1;
  };

  const pushHomeFlights = () => {
    if (homeFlights.length === 0) return;
    const inbound = homeFlights.find((leg) => leg.id.startsWith('home→'));
    const outboundHome = homeFlights.find((leg) => leg.id.endsWith('→home'));
    if (!inbound || !outboundHome) {
      for (const leg of homeFlights) {
        pushOneWayFlight(leg, flyCount === 0 && homeFlights.length === 1 ? 'flights' : undefined);
      }
      return;
    }
    const arrive = flightEnds(inbound);
    const leave = flightEnds(outboundHome);
    const homeCode = arrive.origin || leave.destination;
    const arriveCode = arrive.destination;
    const leaveCode = leave.origin;
    const openJaw = Boolean(arriveCode && leaveCode && arriveCode !== leaveCode);
    const start = first?.startDate || undefined;
    const end = (last?.endDate || first?.endDate) || undefined;
    const arriveName = airportLabel(arriveCode, shortPlace(inbound.toLabel));
    const leaveName = airportCityName(leaveCode) || shortPlace(outboundHome.fromLabel);
    const homeName = shortPlace(input.origin || inbound.fromLabel);
    const outDay = start ? formatTripDate(start, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    const backDay = end ? formatTripDate(end, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    items.unshift(
      blankItem({
        itemKey: 'flights',
        kind: 'flights',
        title: openJaw
          ? `Flights to ${arriveName}, home from ${leaveName}`
          : inbound.gateway && !recognizePlace(inbound.toLabel)?.airport
            ? `Flights to ${arriveName} for ${shortPlace(inbound.toLabel)}`
            : `Flights to ${arriveName}`,
        subtitle: openJaw
          ? `${homeName} → ${arriveName} · ${outDay} · ${airportLabel(leaveCode, leaveName)} → ${homeName} · ${backDay}`
          : `${homeName} ⇄ ${arriveName} · ${[outDay, backDay].filter(Boolean).join(' – ')}`,
        destination: arriveCode,
        startDate: start,
        endDate: end,
        adults,
        origin: homeCode,
        returnFrom: openJaw ? leaveCode : undefined,
        flightTrip: openJaw ? 'openjaw' : 'roundtrip',
        link: 'flights',
        legFromId: last?.id ?? null,
        legToId: first?.id ?? null,
      })
    );
    flyCount += 1;
  };

  const pushLeg = (leg: TripLeg) => {
    if (pushedLegs.has(leg.id)) return;
    pushedLegs.add(leg.id);
    const [rawFrom, rawTo] = leg.id.split('→');
    const legFromId = stopIdFromLegEnd(rawFrom ?? null);
    const legToId = stopIdFromLegEnd(rawTo ?? null);
    if (leg.mode === 'fly') {
      const ends = flightEnds(leg);
      if (ends.origin && ends.destination && ends.origin === ends.destination) {
        const hop = islandHop(leg.fromLabel, leg.toLabel);
        const travelDay = legTravelRaw(leg, input.stops) || undefined;
        if (hop?.mode === 'ferry' || hop) {
          items.push(
            blankItem({
              itemKey: `ferry:${safeLegToken(leg.id)}`,
              kind: 'ferry',
              title: hop?.note || islandHop(leg.fromLabel, leg.toLabel)?.note || 'Fast boat',
              subtitle: legRoute(leg, input.stops) || [tripDates, who].filter(Boolean).join(' · '),
              destination: boatSearchPlace(leg),
              startDate: travelDay || first?.startDate || undefined,
              endDate: travelDay || (last?.endDate || first?.endDate) || undefined,
              adults,
              origin: input.origin,
              link: 'tours',
              legFromId,
              legToId,
            })
          );
        }
        return;
      }
      if (homeLeg(leg)) {
        homeFlights.push(leg);
        return;
      }
      pushOneWayFlight(leg);
      return;
    }
    if (leg.mode === 'drive') {
      if (driveStartsAtHome(leg.fromLabel, input.origin)) return;
      if (leg.id.includes('gate:')) return;
      const place = shortPlace(leg.toLabel) || shortPlace(leg.fromLabel);
      const travelDay = legTravelRaw(leg, input.stops) || undefined;
      const driver = privateDriverHop(leg, input.stops);
      items.push(
        blankItem({
          itemKey: `car:${safeLegToken(leg.id)}`,
          kind: 'car',
          title: driver ? 'Private driver / transfer' : 'Rent a car',
          subtitle: legRoute(leg, input.stops),
          destination: driver ? `${shortPlace(leg.fromLabel)} to ${place} private transfer` : place || 'your trip',
          startDate: travelDay,
          endDate: travelDay,
          adults,
          origin: input.origin,
          link: driver ? 'tours' : 'cars',
          legFromId,
          legToId,
        })
      );
      return;
    }
    if (leg.mode === 'train' || leg.mode === 'bus') {
      const travelDay = legTravelRaw(leg, input.stops) || undefined;
      items.push(
        blankItem({
          itemKey: `train:${safeLegToken(leg.id)}`,
          kind: 'train',
          title: leg.mode === 'bus' ? 'Bus' : 'Train',
          subtitle: [legRoute(leg, input.stops), leg.note].filter(Boolean).join(' · '),
          destination: shortPlace(leg.toLabel) || shortPlace(leg.fromLabel),
          startDate: travelDay,
          endDate: travelDay,
          adults,
          origin: input.origin,
          link: null,
          legFromId,
          legToId,
        })
      );
      return;
    }
    if (leg.mode !== 'ferry') return;
    const route =
      leg.note.trim() || `Ferry from ${shortPlace(leg.fromLabel)} to ${shortPlace(leg.toLabel)}`;
    const travelDay = legTravelRaw(leg, input.stops) || undefined;
    const bcFerry = /bc ferries/i.test(route);
    items.push(
      blankItem({
        itemKey: `ferry:${safeLegToken(leg.id)}`,
        kind: 'ferry',
        title: route,
        subtitle: legRoute(leg, input.stops) || [tripDates, who].filter(Boolean).join(' · '),
        destination: boatSearchPlace(leg),
        startDate: travelDay || first?.startDate || undefined,
        endDate: travelDay || (last?.endDate || first?.endDate) || undefined,
        adults,
        origin: input.origin,
        link: bcFerry ? 'ferry' : 'tours',
        href: bcFerry ? BC_FERRIES_URL : undefined,
        legFromId,
        legToId,
      })
    );
  };

  const stayed = new Set<string>();
  const pushStay = (stop: TripStop) => {
    if (stayed.has(stop.id)) return;
    stayed.add(stop.id);
    const place = staySearchPlace(stop);
    const nights = stopNights(stop);
    const dates = dateRange(stop.startDate, stop.endDate);
    const subtitle = [dates, nights > 0 ? `${nights} night${nights === 1 ? '' : 's'}` : '', who]
      .filter(Boolean)
      .join(' · ');
    items.push(
      blankItem({
        itemKey: `stay:${stop.id}`,
        kind: 'stay',
        stopId: stop.id,
        title: `Stay in ${place}`,
        subtitle,
        destination: place,
        startDate: stop.startDate || undefined,
        endDate: stop.endDate || undefined,
        adults,
        origin: input.origin,
        link: 'hotels',
      })
    );
  };

  if (!local && input.stops.length > 0) {
    for (const leg of context.legs) {
      pushLeg(leg);
      const rawTo = leg.id.split('→')[1] ?? '';
      const toId = /^(gate|port):/.test(rawTo) ? null : stopIdFromLegEnd(rawTo);
      const arrived = input.stops.find((stop) => stop.id === toId);
      if (arrived) pushStay(arrived);
    }
    for (const stop of input.stops) pushStay(stop);
  }

  pushHomeFlights();

  const stopById = new Map(input.stops.map((stop) => [stop.id, stop]));
  const days = [...input.days].sort((a, b) => a.day_index - b.day_index || a.id.localeCompare(b.id));
  for (const day of days) {
    const stop = stopById.get(day.stop_id) ?? input.stops[0];
    if (!stop) continue;
    const place = displayPlaceName(stop);
    const when = day.date
      ? `Day ${day.day_index} · ${formatTripDate(day.date, { day: 'numeric', month: 'short' })}`
      : `Day ${day.day_index}`;
    for (const block of day.blocks) {
      if (!blockNeedsBooking(block)) continue;
      const hint = block.cost_hint?.trim();
      items.push(
        blankItem({
          itemKey: `activity:${day.id}:${block.id}`,
          kind: 'activity',
          title: block.title.trim() || 'Activity',
          subtitle: [when, hint].filter(Boolean).join(' · '),
          destination: place,
          startDate: day.date || stop.startDate || undefined,
          endDate: day.date || stop.startDate || undefined,
          adults,
          origin: input.origin,
          link: 'tours',
        })
      );
    }
  }

  if (first) {
    items.push(
      blankItem({
        itemKey: 'insurance',
        kind: 'insurance',
        title: 'Travel insurance',
        subtitle: [tripDates, who].filter(Boolean).join(' · '),
        destination: displayPlaceName(first),
        startDate: first.startDate || undefined,
        endDate: (last?.endDate || first.endDate) || undefined,
        adults,
        origin: input.origin,
        link: 'insurance',
      })
    );
  }

  return items;
}

function applySaved(item: BookingListItem, saved?: SavedBooking): BookingListItem {
  if (!saved) return item;
  return {
    ...item,
    status: saved.status === 'booked' ? 'booked' : 'to_book',
    fileName: saved.file_name?.trim() || null,
    signedUrl: saved.signed_url?.trim() || null,
    dateNote: dateDriftNote({ ...item, status: saved.status === 'booked' ? 'booked' : 'to_book' }, saved),
  };
}

/** Booking rows only. Prep checklist items (passport, insurance, and the rest) stay off this list. */
export function listBookingItems(
  derived: BookingListItem[],
  saved: SavedBooking[]
): BookingListItem[] {
  const byKey = new Map(saved.map((row) => [row.item_key, row]));
  const items = derived.map((item) => applySaved(item, byKey.get(item.itemKey)));
  for (const row of saved) {
    if (!row.item_key.startsWith('custom:')) continue;
    const title = row.title?.trim();
    if (!title) continue;
    const day = row.day_label?.trim() || null;
    items.push(
      applySaved(
        blankItem({
          itemKey: row.item_key,
          kind: 'custom',
          title,
          subtitle: day || 'Added by you',
          dayLabel: day,
          destination: '',
          adults: 1,
          link: null,
        }),
        row
      )
    );
  }
  return items;
}

export function bookingFilePath(
  userId: string,
  tripId: string,
  itemKey: string,
  fileName: string
): string {
  const safeName = fileName
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^\.+/, '')
    .slice(0, 80) || 'confirmation.pdf';
  return `${userId}/${tripId}/${itemKey}/${safeName}`;
}
