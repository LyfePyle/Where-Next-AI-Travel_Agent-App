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
import { stayLocalChecklist, type LocalRange } from '@/lib/stay-local';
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
  `^(stay:[A-Za-z0-9_-]{1,80}|flights(?::[A-Za-z0-9_-]{1,80})?|ferry:[A-Za-z0-9_-]{1,80}|car:[A-Za-z0-9_-]{1,80}|activity:[A-Za-z0-9_-]{1,80}:[A-Za-z0-9_-]{1,80}|insurance|prep:[a-z0-9-]{1,40}|custom:${UUID})$`
);

/** Schedule lookup only. Where Next does not earn a commission on this link. */
export const BC_FERRIES_URL = 'https://www.bcferries.com/';

export type BookingStatus = 'to_book' | 'booked' | 'done';
export type BookingKind = 'stay' | 'flights' | 'ferry' | 'car' | 'insurance' | 'activity' | 'custom';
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
  link: BookingLink | null;
  /** Set for a ferry row. This is not an affiliate link. */
  href?: string | null;
  /** Set on a custom row when the person typed a day. */
  dayLabel?: string | null;
  status: 'to_book' | 'booked';
  fileName: string | null;
  signedUrl: string | null;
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
  partial: Omit<BookingListItem, 'status' | 'fileName' | 'signedUrl'>
): BookingListItem {
  return { ...partial, href: partial.href ?? null, status: 'to_book', fileName: null, signedUrl: null };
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

function stopById(stops: TripStop[], id: string | null): TripStop | undefined {
  if (!id || id === 'home') return undefined;
  return stops.find((stop) => stop.id === id);
}

function legTravelRaw(leg: TripLeg, stops: TripStop[]): string {
  const parts = leg.id.split('→');
  const to = stopById(stops, parts[1] ?? null);
  const from = stopById(stops, parts[0] ?? null);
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

function flightCopy(leg: TripLeg): { title: string; destination: string } {
  const to = recognizePlace(leg.toLabel);
  const from = recognizePlace(leg.fromLabel);
  const code = leg.gateway;
  const city = leg.gatewayName;
  const toName = shortPlace(leg.toLabel);
  const airport = city && code ? `${city} (${code})` : city || code || '';
  if (airport && to && !to.airport) {
    return { title: `Flights to ${airport} for ${toName}`, destination: city || code || '' };
  }
  if (airport && from && !from.airport) {
    return { title: `Flights from ${airport}`, destination: city || code || '' };
  }
  if (airport) {
    return { title: `Flights to ${airport}`, destination: city || code || '' };
  }
  if (to?.airportName && to.airport) {
    return { title: `Flights to ${to.airportName} (${to.airport})`, destination: to.airportName };
  }
  if (/park/i.test(toName)) {
    return { title: `Flights for ${toName}`, destination: '' };
  }
  return { title: `Flights to ${toName}`, destination: toName };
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
  });
  const local = context.scope === 'local';
  const first = input.stops[0];
  const last = input.stops[input.stops.length - 1];
  const tripDates = first
    ? dateRange(first.startDate, last?.endDate || first.endDate)
    : '';

  let flyCount = 0;
  const pushedLegs = new Set<string>();

  const pushLeg = (leg: TripLeg) => {
    if (pushedLegs.has(leg.id)) return;
    pushedLegs.add(leg.id);
    if (leg.mode === 'fly') {
      const copy = flightCopy(leg);
      const travelDay = legTravelRaw(leg, input.stops) || undefined;
      items.push(
        blankItem({
          itemKey: flyCount === 0 ? 'flights' : `flights:${safeLegToken(leg.id)}`,
          kind: 'flights',
          title: copy.title,
          subtitle: legRoute(leg, input.stops),
          destination: copy.destination,
          startDate: travelDay,
          endDate: travelDay,
          adults,
          origin: input.origin,
          link: copy.destination ? 'flights' : null,
        })
      );
      flyCount += 1;
      return;
    }
    if (leg.mode === 'drive') {
      if (driveStartsAtHome(leg.fromLabel, input.origin)) return;
      const place = shortPlace(leg.toLabel) || shortPlace(leg.fromLabel);
      const travelDay = legTravelRaw(leg, input.stops) || undefined;
      items.push(
        blankItem({
          itemKey: `car:${safeLegToken(leg.id)}`,
          kind: 'car',
          title: 'Rent a car',
          subtitle: legRoute(leg, input.stops),
          destination: place || 'your trip',
          startDate: travelDay,
          endDate: travelDay,
          adults,
          origin: input.origin,
          link: 'cars',
        })
      );
      return;
    }
    if (leg.mode !== 'ferry') return;
    const route =
      leg.note.trim() || `Ferry from ${shortPlace(leg.fromLabel)} to ${shortPlace(leg.toLabel)}`;
    const travelDay = legTravelRaw(leg, input.stops) || undefined;
    items.push(
      blankItem({
        itemKey: `ferry:${safeLegToken(leg.id)}`,
        kind: 'ferry',
        title: route,
        subtitle: legRoute(leg, input.stops) || [tripDates, who].filter(Boolean).join(' · '),
        destination: shortPlace(leg.toLabel),
        startDate: travelDay || first?.startDate || undefined,
        endDate: travelDay || (last?.endDate || first?.endDate) || undefined,
        adults,
        origin: input.origin,
        link: 'ferry',
        href: BC_FERRIES_URL,
      })
    );
  };

  const legBetween = (fromId: string | null, toId: string | null) =>
    context.legs.find((leg) => leg.id === `${fromId ?? 'home'}→${toId ?? 'home'}`);

  if (!local && input.stops.length > 0) {
    const arrival = legBetween(null, input.stops[0].id);
    if (arrival) pushLeg(arrival);
    for (let i = 0; i < input.stops.length; i += 1) {
      const stop = input.stops[i];
      const place = displayPlaceName(stop);
      const nights = stopNights(stop);
      const dates = dateRange(stop.startDate, stop.endDate);
      const subtitle = [dates, nights > 0 ? `${nights} night${nights === 1 ? '' : 's'}` : '', who]
        .filter(Boolean)
        .join(' · ');
      items.push(
        blankItem({
          itemKey: `stay:${stop.id}`,
          kind: 'stay',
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
      const nextId = input.stops[i + 1]?.id ?? null;
      const onward = legBetween(stop.id, nextId);
      if (onward) pushLeg(onward);
    }
  }

  for (const leg of context.legs) pushLeg(leg);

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
