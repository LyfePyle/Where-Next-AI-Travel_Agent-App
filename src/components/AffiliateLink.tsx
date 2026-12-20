'use client';

/**
 * Reusable affiliate link — logs a click row then opens the partner URL in a new tab.
 * Uses the internal /api/affiliate/redirect route so destination/dates/tripId stay
 * consistent with Trip Hub and openAffiliateRedirect().
 */

import type { CSSProperties, ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import type { AffiliateType } from '@/lib/affiliates';
import { buildAffiliateRedirectUrl } from '@/lib/payments';

export interface AffiliateLinkProps {
  type: AffiliateType;
  destination: string;
  startDate?: string;
  endDate?: string;
  adults?: number;
  kids?: number;
  origin?: string;
  tripId?: string;
  /** single | multi-city | multi-country | stay-local */
  tripType?: string;
  /** Destination country, for partners that search by country. */
  country?: string;
  /** roundtrip | openjaw | oneway. Flight searches only. */
  flightTrip?: string;
  /** Airport you fly home from on an open-jaw search. */
  returnFrom?: string;
  /** Override the path stored with the click. Defaults to the current page. */
  page?: string;
  /** Display label (used when children not provided) */
  label?: string;
  partner?: string;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}

export default function AffiliateLink({
  type,
  destination,
  startDate,
  endDate,
  adults,
  kids,
  origin,
  tripId,
  tripType,
  country,
  flightTrip,
  returnFrom,
  page,
  partner,
  label,
  className,
  style,
  children,
}: AffiliateLinkProps) {
  const pathname = usePathname();
  const href = buildAffiliateRedirectUrl(type, {
    destination,
    startDate,
    endDate,
    adults,
    kids,
    origin,
    tripId,
    partner,
    country,
    tripType,
    flightTrip,
    returnFrom,
    page: page ?? pathname,
  });

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer sponsored"
      className={className}
      style={style}
    >
      {children ?? label ?? 'Book'}
    </a>
  );
}
