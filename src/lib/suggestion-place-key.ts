import { suggestionThemeKey } from '@/lib/suggestion-dedupe';

/** Cards that share a city still stay separate when the route or theme differs. */
export function suggestionPlaceKey(suggestion: {
  city?: string;
  destination?: string;
  country?: string;
  stops?: string[];
  highlights?: string[];
}): string {
  const country = (suggestion.country || '').trim().toLowerCase();
  const stops = (suggestion.stops ?? []).map((stop) => stop.trim().toLowerCase()).filter(Boolean);
  if (stops.length >= 2) return `route|${stops.join('>')}|${country}`;
  return `${suggestionThemeKey(suggestion)}|${country}`;
}
