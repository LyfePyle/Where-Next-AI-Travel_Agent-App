import type { PlaceSuggestion } from '@/lib/place-suggest';

export type TravelPlaceKind = 'Continent' | 'Region' | 'Country';

type TravelPlace = {
  name: string;
  kind: TravelPlaceKind;
  /** Extra spellings that should match this one row, not add another. */
  aliases?: string[];
};

/**
 * Continents and the regions already used on the homepage, plus the broader
 * names travelers type. Longer, more specific names stay in this order so
 * "asia" lists Southeast Asia before a later word match.
 */
const PLACES: TravelPlace[] = [
  { name: 'Asia', kind: 'Continent' },
  { name: 'Europe', kind: 'Continent' },
  { name: 'Africa', kind: 'Continent' },
  { name: 'North America', kind: 'Continent' },
  { name: 'South America', kind: 'Continent' },
  { name: 'Oceania', kind: 'Continent' },

  { name: 'Southeast Asia', kind: 'Region', aliases: ['South East Asia'] },
  { name: 'East Asia', kind: 'Region' },
  { name: 'Central Asia', kind: 'Region' },
  { name: 'South Asia', kind: 'Region' },
  { name: 'Western Europe', kind: 'Region' },
  { name: 'Eastern Europe', kind: 'Region' },
  { name: 'Northern Europe', kind: 'Region' },
  { name: 'Southern Europe', kind: 'Region' },
  { name: 'Scandinavia', kind: 'Region' },
  { name: 'the Balkans', kind: 'Region', aliases: ['Balkans'] },
  { name: 'the Mediterranean', kind: 'Region', aliases: ['Mediterranean'] },
  { name: 'Central America', kind: 'Region' },
  { name: 'the Caribbean', kind: 'Region', aliases: ['Caribbean'] },
  { name: 'Patagonia', kind: 'Region' },
  { name: 'East Africa', kind: 'Region' },
  { name: 'Southern Africa', kind: 'Region' },
  { name: 'West Africa', kind: 'Region' },
  { name: 'North Africa', kind: 'Region' },
  { name: 'the Middle East', kind: 'Region', aliases: ['Middle East'] },
  { name: 'the South Pacific', kind: 'Region', aliases: ['South Pacific'] },
  { name: 'the Alps', kind: 'Region', aliases: ['Alps'] },
  { name: 'Tuscany', kind: 'Region', aliases: ['Toscana'] },
  { name: 'Sicily', kind: 'Region', aliases: ['Sicilia'] },
];

const COUNTRY_NAMES = countryNames();

function countryNames(): string[] {
  const display = new Intl.DisplayNames(['en'], { type: 'region' });
  // These alpha-2 codes have English names but are not countries.
  const notCountries = new Set(['EU', 'EZ', 'UN', 'QO', 'XA', 'XB', 'XC', 'ZZ']);
  const names: string[] = [];
  for (let i = 65; i <= 90; i++) {
    for (let j = 65; j <= 90; j++) {
      const code = String.fromCharCode(i) + String.fromCharCode(j);
      if (notCountries.has(code)) continue;
      let name: string | undefined;
      try {
        name = display.of(code);
      } catch {
        continue;
      }
      if (!name || name === code || name.length < 3) continue;
      names.push(name);
    }
  }
  return [...new Set(names)].sort((a, b) => a.localeCompare(b));
}

function words(value: string): string[] {
  return value.toLowerCase().split(/[\s-]+/).filter(Boolean);
}

function matchRank(name: string, query: string): number | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  if (name.toLowerCase().startsWith(q)) return 0;
  if (words(name).some((word) => word.startsWith(q))) return 1;
  return null;
}

/** Continents, regions, and countries, with the spellings travelers type. */
export function travelPlaceNames(): { name: string; aliases: string[] }[] {
  const rows = PLACES.map((place) => ({
    name: place.name,
    aliases: place.aliases ?? [],
  }));
  for (const name of COUNTRY_NAMES) rows.push({ name, aliases: [] });
  return rows;
}

/** The whole typed destination is a continent, region, or country. */
export function isTravelPlaceName(value: string): boolean {
  return travelPlaceKind(value) != null;
}

export function travelPlaceKind(value: string): TravelPlaceKind | null {
  const cleaned = value.trim().toLowerCase();
  if (!cleaned) return null;
  for (const place of PLACES) {
    if (place.name.toLowerCase() === cleaned) return place.kind;
    if (place.aliases?.some((alias) => alias.toLowerCase() === cleaned)) return place.kind;
  }
  if (COUNTRY_NAMES.some((name) => name.toLowerCase() === cleaned)) return 'Country';
  return null;
}

/** Catalog rows for the destination box. Prefix matches come before word matches. */
export function travelPlaceSuggestions(query: string): PlaceSuggestion[] {
  const q = query.trim().toLowerCase();
  if (q.length < 3) return [];

  const hits: { place: TravelPlace; rank: number; index: number }[] = [];
  PLACES.forEach((place, index) => {
    const names = [place.name, ...(place.aliases ?? [])];
    const rank = names.reduce<number | null>((best, name) => {
      const next = matchRank(name, q);
      if (next == null) return best;
      return best == null ? next : Math.min(best, next);
    }, null);
    if (rank != null) hits.push({ place, rank, index });
  });

  hits.sort((a, b) => a.rank - b.rank || a.index - b.index);

  const countries = COUNTRY_NAMES.filter((name) => matchRank(name, q) != null).sort((a, b) => {
    const rank = (matchRank(a, q) ?? 9) - (matchRank(b, q) ?? 9);
    return rank || a.localeCompare(b);
  });

  const rows: PlaceSuggestion[] = hits.map(({ place }) => toSuggestion(place.name, place.kind));
  for (const name of countries) rows.push(toSuggestion(name, 'Country'));
  return rows.slice(0, 8);
}

function toSuggestion(name: string, kind: TravelPlaceKind): PlaceSuggestion {
  return {
    label: name,
    city: name,
    country: kind === 'Country' ? name : '',
    lat: 0,
    lng: 0,
    storable: false,
    type: kind,
  };
}
