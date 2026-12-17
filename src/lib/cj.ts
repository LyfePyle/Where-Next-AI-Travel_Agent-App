/**
 * Commission Junction deep links.
 * Expedia Canada (and later CJ programs) use:
 *   https://www.jdoqocy.com/click-{PID}-{AID}?url={encoded target}
 * PID is the Where Next site id (NEXT_PUBLIC_CJ_PID). AID is the advertiser link id.
 */

/** CAN - Expedia Deep Link. Target may be any expedia.ca page. */
export const EXPEDIA_CANADA_AID = '13859169';

const DIGITS = /^\d+$/;

export function cjPublisherId(): string {
  const pid = (process.env.NEXT_PUBLIC_CJ_PID ?? '').trim();
  return DIGITS.test(pid) ? pid : '';
}

/**
 * Wrap a merchant URL in a CJ click link. Without a publisher id, return the
 * target unchanged so search still works before the env var is set.
 * `url` is the param CJ's Click URL tab generated for this deep link.
 */
export function cjDeepLink(
  targetUrl: string,
  aid: string = EXPEDIA_CANADA_AID,
  pid: string = cjPublisherId()
): string {
  if (!DIGITS.test(pid) || !DIGITS.test(aid)) return targetUrl;
  return `https://www.jdoqocy.com/click-${pid}-${aid}?url=${encodeURIComponent(targetUrl)}`;
}

/** Booking.com United Kingdom evergreen. Deep-link with ?url=. */
export const CJ_BOOKING_UK = 'https://www.jdoqocy.com/click-101760865-15734754';
/** World Nomads evergreen. No destination url= parameter. */
export const CJ_WORLD_NOMADS = 'https://www.jdoqocy.com/click-101760865-15736546';
/** Carla homepage evergreen. No deep link until one is confirmed. */
export const CJ_CARLA = 'https://www.jdoqocy.com/click-101760865-17094338';

/** Add sid to a CJ click URL. Leaves other query params, including url=, as they are. */
export function cjTrackedClick(clickUrl: string, sid?: string | null): string {
  const url = new URL(clickUrl);
  const value = sid?.trim();
  if (value) url.searchParams.set('sid', value);
  return url.toString();
}
