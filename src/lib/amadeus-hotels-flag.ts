/**
 * Amadeus hotel search stays off.
 * The old routes invented hotels ("Grand {city} Hotel") when live inventory
 * was missing. Duffel Stays is the intended replacement, and it is not live.
 * NEXT_PUBLIC_ENABLE_AMADEUS_HOTELS cannot turn this back on.
 */
export function isAmadeusHotelsEnabled(): boolean {
  return false;
}
