/**
 * Hotel search needs the town people stay in.
 * A park or reserve can stay as the trip stop.
 */

import { bookableLabel } from '@/lib/bookable-place';
import { titleCasePlace } from '@/lib/display-place';

function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const GATEWAY_TOWN: Record<string, string> = {
  'banff national park': 'Banff',
  'banff np': 'Banff',
  'tanjung puting': 'Kumai',
  'tanjung puting national park': 'Kumai',
  tangkoko: 'Batu Putih',
  'tangkoko nature reserve': 'Batu Putih',
  'tangkoko batuangus': 'Batu Putih',
  'tangkoko duasaudara': 'Batu Putih',
};

/** Town to search for a stay. Parks and reserves map to the gateway town. */
export function staySearchTown(label: string | null | undefined): string {
  const name = (label ?? '').split(',')[0]?.trim() ?? '';
  if (!name) return '';
  return GATEWAY_TOWN[fold(name)] ?? name;
}

/** Bookable stay destination, with country when it helps partner search. */
export function staySearchPlace(stop: {
  city?: string;
  country?: string;
  destination: string;
}): string {
  const town = staySearchTown(stop.city || stop.destination);
  if (town) return titleCasePlace(bookableLabel(town, stop.country));
  return titleCasePlace(stop.destination.trim());
}
