/**
 * Rows for the Bookings tab.
 *
 * An outing is bookable by a keyword rule on its title and description, not a
 * flag stored at generation time. The Swiss trip (and any other saved
 * itinerary) was written before a flag existed, so the rule has to work on
 * text that is already saved. Meals are never bookable. A tour, ticket, cable
 * car, class, guided outing, hike, or similar is. Anything else, including
 * "relax at the lake" or "stroll the old town", is left off the list.
 */

import { displayPlaceName } from '@/lib/book-offers';
import { stayLocalChecklist, type LocalRange } from '@/lib/stay-local';
import { formatTripDate, nightsBetween } from '@/lib/trip-stops';
import type { TripStop } from '@/types/trip';

const MEAL =
  /\b(dinners?|lunches?|breakfasts?|brunches?|suppers?|restaurants?)\b/i;

const BOOKABLE =
  /\b(tours?|tickets?|cable\s*cars?|gondolas?|funiculars?|cogwheels?|cog railways?|class(?:es)?|lessons?|workshops?|guided|hikes?|hiking|summits?|museums?|cruises?|excursions?|admissions?|safaris?|concerts?|climbs?|climbing|ferr(?:y|ies)|tastings?)\b/i;

const UUID =
  '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';

const ITEM_KEY = new RegExp(
  `^(stay:[A-Za-z0-9_-]{1,80}|flights|activity:[A-Za-z0-9_-]{1,80}:[A-Za-z0-9_-]{1,80}|prep:[a-z0-9-]{1,40}|custom:${UUID})$`
);

export type BookingStatus = 'to_book' | 'booked' | 'done';
export type BookingKind = 'stay' | 'flights' | 'activity' | 'custom';
export type BookingLink = 'hotels' | 'flights' | 'tours';

export interface ItineraryDayInput {
  id: string;
  stop_id: string;
  day_index: number;
  date?: string | null;
  blocks: Array<{
    id: string;
    title: string;
    description?: string;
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

export function isBookableOuting(title: string, description = ''): boolean {
  const text = `${title} ${description}`.replace(/\s+/g, ' ').trim();
  if (!text) return false;
  if (MEAL.test(text)) return false;
  return BOOKABLE.test(text);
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
  return { ...partial, status: 'to_book', fileName: null, signedUrl: null };
}

export function deriveBookingItems(input: {
  stops: TripStop[];
  days: ItineraryDayInput[];
  adults: number;
  kids: number;
  origin?: string;
  stayLocal?: LocalRange | null;
}): BookingListItem[] {
  const adults = Math.max(1, input.adults || 1);
  const kids = Math.max(0, input.kids || 0);
  const who = travellersLabel(adults, kids);
  const items: BookingListItem[] = [];

  for (const stop of input.stops) {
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
  }

  if (!input.stayLocal && input.stops.length > 0) {
    const first = input.stops[0];
    const last = input.stops[input.stops.length - 1];
    const place = displayPlaceName(first);
    const dates = dateRange(first.startDate, last.endDate || first.endDate);
    items.push(
      blankItem({
        itemKey: 'flights',
        kind: 'flights',
        title: `Flights to ${place}`,
        subtitle: [dates, who].filter(Boolean).join(' · '),
        destination: place,
        startDate: first.startDate || undefined,
        endDate: (last.endDate || first.endDate) || undefined,
        adults,
        origin: input.origin,
        link: 'flights',
      })
    );
  }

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
      if (!isBookableOuting(block.title, block.description)) continue;
      items.push(
        blankItem({
          itemKey: `activity:${day.id}:${block.id}`,
          kind: 'activity',
          title: block.title.trim() || 'Activity',
          subtitle: when,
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
