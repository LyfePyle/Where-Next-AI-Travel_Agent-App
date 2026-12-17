/**
 * Country names shown to travellers are English.
 * Geocoders often return the local name (Slovensko, Magyarország).
 */

const regionDisplay =
  typeof Intl !== 'undefined' ? new Intl.DisplayNames(['en'], { type: 'region' }) : null;

export function foldCountryKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Local and alternate names that should display as one English country. */
const ENGLISH_NAME: Record<string, string> = {
  slovensko: 'Slovakia',
  magyarorszag: 'Hungary',
  osterreich: 'Austria',
  deutschland: 'Germany',
  espana: 'Spain',
  italia: 'Italy',
  polska: 'Poland',
  cesko: 'Czechia',
  'ceska republika': 'Czechia',
  nederland: 'Netherlands',
  sverige: 'Sweden',
  norge: 'Norway',
  danmark: 'Denmark',
  suomi: 'Finland',
  hellas: 'Greece',
  ellada: 'Greece',
  turkiye: 'Turkey',
  hrvatska: 'Croatia',
  slovenija: 'Slovenia',
  belgie: 'Belgium',
  belgique: 'Belgium',
  schweiz: 'Switzerland',
  suisse: 'Switzerland',
  svizzera: 'Switzerland',
  brasil: 'Brazil',
  mexico: 'Mexico',
  uk: 'United Kingdom',
  usa: 'United States',
  us: 'United States',
  'u s a': 'United States',
  'great britain': 'United Kingdom',
};

export function englishCountryName(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return trimmed;
  if (/^[a-z]{2}$/i.test(trimmed) && regionDisplay) {
    return regionDisplay.of(trimmed.toUpperCase()) ?? trimmed;
  }
  return ENGLISH_NAME[foldCountryKey(trimmed)] ?? trimmed;
}

/** Replace a trailing local country name. Leaves regions such as British Columbia alone. */
export function englishPlaceLabel(label: string): string {
  const trimmed = label.trim();
  const parts = trimmed.split(',').map((part) => part.trim()).filter(Boolean);
  if (parts.length < 2) return trimmed;
  const last = parts[parts.length - 1];
  const english = englishCountryName(last);
  if (english === last) return trimmed;
  parts[parts.length - 1] = english;
  return parts.join(', ');
}
