/**
 * src/lib/payments.ts
 * Payments feature flag + affiliate fallback helper.
 *
 * When NEXT_PUBLIC_ENABLE_PAYMENTS !== 'true' (the default), the app is
 * affiliate-only: live Stripe checkout is disabled and "Book" actions route to
 * partner affiliate links instead. All Stripe code is left intact and dormant —
 * flip the flag to 'true' (locally and in Vercel) to re-enable payments.
 */

import type { AffiliateType } from '@/lib/affiliates';

/** True only when payments are explicitly enabled. Safe on client and server. */
export function isPaymentsEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_PAYMENTS === 'true';
}

export interface AffiliateRedirectParams {
  destination: string;
  startDate?: string;
  endDate?: string;
  adults?: number;
  kids?: number;
  origin?: string;
  tripId?: string;
  /** Optional. Hotels: expedia | booking. Tours: viator | klook. Flights: aviasales. eSIM: airalo. */
  partner?: string;
  /** Destination country, used when a partner search needs a country rather than a city. */
  country?: string;
  /** single | multi-city | multi-country | stay-local */
  tripType?: string;
  /** roundtrip | openjaw | oneway. Flight searches only. */
  flightTrip?: string;
  /** Airport you fly home from on an open-jaw search. */
  returnFrom?: string;
  /** Path the click happened on, e.g. /my-trip/abc */
  page?: string;
}

/**
 * Build the internal affiliate redirect URL — the same endpoint the Trip Hub
 * Book tab uses, so click tracking stays consistent (logged server-side in
 * /api/affiliate/redirect before redirecting to the partner).
 */
export function buildAffiliateRedirectUrl(
  type: AffiliateType,
  params: AffiliateRedirectParams
): string {
  const sp = new URLSearchParams();
  sp.set('type', type);
  sp.set('destination', params.destination);
  if (params.startDate) sp.set('startDate', params.startDate);
  if (params.endDate) sp.set('endDate', params.endDate);
  if (params.adults != null) sp.set('adults', String(params.adults));
  if (params.kids != null) sp.set('kids', String(params.kids));
  if (params.origin) sp.set('origin', params.origin);
  if (params.tripId) sp.set('tripId', params.tripId);
  if (params.partner) sp.set('partner', params.partner);
  if (params.country) sp.set('country', params.country);
  if (params.tripType) sp.set('tripType', params.tripType);
  if (params.flightTrip) sp.set('flightTrip', params.flightTrip);
  if (params.returnFrom) sp.set('returnFrom', params.returnFrom);
  if (params.page) sp.set('page', params.page);
  return `/api/affiliate/redirect?${sp.toString()}`;
}

/** Open the affiliate redirect for a booking item in a new tab. */
export function openAffiliateRedirect(
  type: AffiliateType,
  params: AffiliateRedirectParams
): void {
  if (typeof window === 'undefined') return;
  window.open(
    buildAffiliateRedirectUrl(type, {
      ...params,
      page: params.page ?? window.location.pathname,
    }),
    '_blank',
    'noopener,noreferrer'
  );
}
