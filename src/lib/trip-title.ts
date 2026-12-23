import { listedTownsForPlace } from '@/lib/broad-destination';
import { cleanPlaceLabel } from '@/lib/place-display-name';
import { regionTownsFor } from '@/lib/region-places';

function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function cityOf(stop: { city?: string; destination?: string }): string {
  return (stop.city || stop.destination?.split(',')[0] || '').trim();
}

function placeInTrip(name: string, stops: Array<{ city?: string; destination?: string }>): boolean {
  const key = fold(name);
  if (!key) return false;
  return stops.some((stop) => fold(cityOf(stop)) === key || fold(stop.destination || '') === key);
}

/** Title for a saved trip. Never names a place that is not on the trip. */
export function tripTitleForSave(
  searched: string,
  stops: Array<{ city?: string; country?: string; destination?: string }>
): string {
  const cleaned = cleanPlaceLabel(searched);
  const head = cleaned.split(',')[0]?.trim() || cleaned.trim();
  const listed = head ? listedTownsForPlace(head) : null;
  const regionTowns = head ? regionTownsFor(head) : null;
  if ((listed || regionTowns?.length) && stops.length > 0) {
    const regionCountry = fold(listed?.country || regionTowns?.[0]?.country || '');
    const stillInRegion = stops.every((stop) => {
      const country = fold(stop.country || '');
      return !regionCountry || !country || country === regionCountry;
    });
    if (stillInRegion) return `${head} Trip`;
  }
  if (head && placeInTrip(head, stops)) return `${head} Trip`;

  const countries = [
    ...new Set(stops.map((stop) => (stop.country || '').trim()).filter(Boolean)),
  ];
  if (countries.length === 1) return `${countries[0]} Trip`;

  const first = cityOf(stops[0] ?? {});
  return first ? `${first} Trip` : 'Your Trip';
}
