const FILLER =
  /\b(a|an|the|and|in|of|to|for|with|trip|escape|journey|getaway|break|tour|cultural|culture|parisian|history|art|gastronomy|foodie|romantic|classic|best|ultimate)\b/gi;

function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Theme left after dropping the city name and generic travel words. */
export function suggestionThemeKey(
  suggestion: { destination?: string; city?: string; stops?: string[]; highlights?: string[] },
  cityName = ''
): string {
  const city = fold(cityName || suggestion.city || '');
  const stops = (suggestion.stops ?? []).map(fold).filter(Boolean);
  if (stops.length >= 2) return `route|${stops.join('>')}`;
  const raw = fold(String(suggestion.destination || ''));
  const withoutCity = city ? raw.replace(new RegExp(`\\b${city}\\b`, 'g'), ' ') : raw;
  const theme = withoutCity.replace(FILLER, ' ').replace(/\s+/g, ' ').trim();
  if (theme) return `theme|${theme}`;
  const highlight = fold((suggestion.highlights ?? []).slice(0, 2).join(' '));
  return highlight ? `generic|${highlight}` : 'generic|city';
}

export function dedupeNearDuplicateSuggestions<T extends {
  destination?: string;
  city?: string;
  stops?: string[];
  highlights?: string[];
}>(suggestions: T[], cityName = ''): T[] {
  const seen = new Set<string>();
  const kept: T[] = [];
  for (const suggestion of suggestions) {
    const key = suggestionThemeKey(suggestion, cityName);
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(suggestion);
  }
  return kept;
}
