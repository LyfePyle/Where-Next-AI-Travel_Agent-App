/**
 * src/lib/affiliate-clicks.ts
 * Shared helpers for logging affiliate clicks to Supabase.
 */

import type { AffiliateType } from '@/lib/affiliates';

export type AffiliateItemType = 'flight' | 'hotel' | 'tour' | 'car' | 'insurance' | 'esim';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Map AffiliateType → DB item_type. Every bookable category is logged, including insurance. */
export function toItemType(type: AffiliateType): AffiliateItemType | null {
  switch (type) {
    case 'flights':
      return 'flight';
    case 'hotels':
      return 'hotel';
    case 'tours':
    case 'experiences':
      return 'tour';
    case 'cars':
      return 'car';
    case 'insurance':
      return 'insurance';
    case 'esim':
      return 'esim';
    default:
      return null;
  }
}

/** Trim a click field so a long path or place name cannot blow the row. */
export function clipClickText(value: string | null | undefined, max: number): string | null {
  const text = value?.trim() ?? '';
  if (!text) return null;
  return text.slice(0, max);
}

/** Normalize display partner names to stable slugs for the DB. */
export function normalizePartner(partner: string): string {
  const map: Record<string, string> = {
    Expedia: 'expedia',
    'Booking.com': 'booking.com',
    Viator: 'viator',
    GetYourGuide: 'getyourguide',
    Skyscanner: 'skyscanner',
    'RentalCars.com': 'hertz',
    'World Nomads': 'worldnomads',
    Airalo: 'airalo',
    Klook: 'klook',
    Aviasales: 'aviasales',
  };
  return map[partner] ?? partner.toLowerCase().replace(/\s+/g, '');
}

export function isValidTripId(id: string | null | undefined): id is string {
  return !!id && UUID_RE.test(id);
}

export interface AffiliateClickPayload {
  userId?: string | null;
  tripId?: string | null;
  itemType: AffiliateItemType;
  partner: string;
  url: string;
  tripType?: string | null;
  page?: string | null;
  destination?: string | null;
}
