/**
 * The name on a suggestion card, not the geocoder's official label.
 * "Chiang Mai City Municipality" is Chiang Mai. "Ko Lanta Noi" is the small
 * northern island; the beaches are Koh Lanta. A vibe title is not part of the name.
 */

import { foldCountryKey } from '@/lib/english-country';

const VIBE_PREFIX =
  /^(coastal|cultural|mountain|island|quiet|serene|hidden|romantic|local)\s+(escape|gem|break|retreat|getaway|adventure)\s+/i;

export function cleanCityName(raw: string): string {
  let name = raw.trim().replace(VIBE_PREFIX, '');
  name = name.replace(/^(pulau|isla|ilha|île|ile)\s+/i, '');
  name = name.replace(/\s+(city\s+municipality|municipality)$/i, '').trim();
  name = name.replace(/^(pulau|isla|ilha|île|ile)\s+/i, '').trim();
  if (/^(ko|koh)\s+lanta(\s+(noi|yai))?$/i.test(name)) return 'Koh Lanta';
  return name;
}

/**
 * "Bali Island", "Island of Maui", and "Hawaiian Islands" name the place
 * without the Island word. The full name is tried first, so Rhode Island stays.
 */
export function stripIslandAffixes(raw: string): string {
  const name = raw.trim();
  if (!name) return name;
  const withoutPrefix = name.replace(/^(the\s+)?islands?\s+of\s+/i, '').trim();
  const withoutSuffix = withoutPrefix.replace(/\s+islands?$/i, '').trim();
  return withoutSuffix || name;
}

/** Lookup that lands on the main place, not a municipality or the small island. */
export function geocodeQueryForCity(name: string): string {
  if (cleanCityName(name) === 'Koh Lanta') return 'Ko Lanta Yai';
  return cleanCityName(name);
}

/** Keep the card's name when it is the same place as the geocoder's label. */
export function chooseDisplayCity(travelerRaw: string, resolvedRaw: string): string {
  const traveler = cleanCityName(travelerRaw);
  const resolved = cleanCityName(resolvedRaw);
  if (!traveler) return resolved || resolvedRaw.trim();
  if (!resolved) return traveler;
  if (foldCountryKey(traveler) === foldCountryKey(resolved)) {
    if (/[A-Z]/.test(traveler)) return traveler;
    if (/[A-Z]/.test(resolved)) return resolved;
    return traveler;
  }
  return resolved;
}
