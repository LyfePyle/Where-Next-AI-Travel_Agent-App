/**
 * The name on a suggestion card, not the geocoder's official label.
 * "Chiang Mai City Municipality" is Chiang Mai. "Ko Lanta Noi" is the small
 * northern island; the beaches are Koh Lanta. A vibe title is not part of the name.
 */

import { foldCountryKey } from '@/lib/english-country';

const VIBE_PREFIX =
  /^(coastal|cultural|mountain|island|quiet|serene|hidden|romantic|local)\s+(escape|gem|break|retreat|getaway|adventure)\s+/i;

/**
 * Short names that mean the same island. Every other Island / Isla name stays
 * whole, so Vancouver Island is not rewritten as Vancouver.
 */
const SHORT_ISLAND_NAMES: Record<string, string> = {
  bali: 'Bali',
  lombok: 'Lombok',
  phuket: 'Phuket',
  maui: 'Maui',
  'koh samui': 'Koh Samui',
  'ko samui': 'Koh Samui',
  sicily: 'Sicily',
  sicilia: 'Sicily',
};

function foldIslandKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Bali, Lombok, Phuket, Maui, Koh Samui, or Sicily when the short name is the same place. */
export function shortIslandName(raw: string): string | null {
  const folded = foldIslandKey(raw);
  if (!folded) return null;
  if (SHORT_ISLAND_NAMES[folded]) return SHORT_ISLAND_NAMES[folded];
  const withoutPrefix = folded
    .replace(/^(the )?(pulau|isla|ilha|ile|island of|islands of)\s+/, '')
    .trim();
  const withoutSuffix = withoutPrefix.replace(/\s+islands?$/, '').trim();
  return SHORT_ISLAND_NAMES[withoutSuffix] ?? null;
}

export function cleanCityName(raw: string): string {
  let name = raw.trim().replace(VIBE_PREFIX, '');
  name = name.replace(/\s+(city\s+municipality|municipality)$/i, '').trim();
  if (/^(ko|koh)\s+lanta(\s+(noi|yai))?$/i.test(name)) return 'Koh Lanta';
  return shortIslandName(name) ?? name;
}

/**
 * Shorten Island / Isla wording only when the short name is the same place.
 * "Bali Island" becomes Bali. "Vancouver Island" stays Vancouver Island.
 */
export function stripIslandAffixes(raw: string): string {
  const name = raw.trim();
  if (!name) return name;
  return shortIslandName(name) ?? name;
}

/** Traveler-facing place label: Pulau Bali and Bali Island both become Bali. */
export function cleanPlaceLabel(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return trimmed;
  if (trimmed.includes('→')) {
    return trimmed
      .split('→')
      .map((part) => cleanPlaceLabel(part.trim()))
      .filter(Boolean)
      .join(' → ');
  }
  const parts = trimmed.split(',').map((part) => part.trim()).filter(Boolean);
  if (!parts.length) return trimmed;
  parts[0] = cleanCityName(parts[0]) || parts[0];
  return parts.join(', ');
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
