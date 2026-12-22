import { listedTownsForPlace } from '@/lib/broad-destination';
import type { ValidatedPlace } from '@/lib/validate-place';

type TownCoord = { country: string; lat: number; lng: number };

/**
 * Confirm-popup coordinates for towns already listed on a region.
 * Patagonia includes towns in both Argentina and Chile.
 */
const TOWN_COORDS: Record<string, TownCoord> = {
  lucerne: { country: 'Switzerland', lat: 47.0502, lng: 8.3093 },
  interlaken: { country: 'Switzerland', lat: 46.6863, lng: 7.8632 },
  zermatt: { country: 'Switzerland', lat: 46.0207, lng: 7.7491 },
  grindelwald: { country: 'Switzerland', lat: 46.6242, lng: 8.0414 },
  lauterbrunnen: { country: 'Switzerland', lat: 46.5935, lng: 7.9091 },
  wengen: { country: 'Switzerland', lat: 46.608, lng: 7.921 },
  murren: { country: 'Switzerland', lat: 46.5594, lng: 7.8926 },
  andermatt: { country: 'Switzerland', lat: 46.6356, lng: 8.594 },
  'st moritz': { country: 'Switzerland', lat: 46.4908, lng: 9.8355 },
  davos: { country: 'Switzerland', lat: 46.8027, lng: 9.836 },
  verbier: { country: 'Switzerland', lat: 46.0964, lng: 7.2286 },
  positano: { country: 'Italy', lat: 40.6281, lng: 14.4849 },
  amalfi: { country: 'Italy', lat: 40.634, lng: 14.6027 },
  sorrento: { country: 'Italy', lat: 40.6263, lng: 14.3758 },
  ravello: { country: 'Italy', lat: 40.6492, lng: 14.6117 },
  capri: { country: 'Italy', lat: 40.5532, lng: 14.2222 },
  florence: { country: 'Italy', lat: 43.7696, lng: 11.2558 },
  siena: { country: 'Italy', lat: 43.3188, lng: 11.3308 },
  lucca: { country: 'Italy', lat: 43.8429, lng: 10.5027 },
  pisa: { country: 'Italy', lat: 43.7228, lng: 10.4017 },
  pienza: { country: 'Italy', lat: 43.0766, lng: 11.6786 },
  'san gimignano': { country: 'Italy', lat: 43.4677, lng: 11.0431 },
  volterra: { country: 'Italy', lat: 43.4026, lng: 10.861 },
  arezzo: { country: 'Italy', lat: 43.4633, lng: 11.8796 },
  cortona: { country: 'Italy', lat: 43.275, lng: 11.985 },
  'el calafate': { country: 'Argentina', lat: -50.3379, lng: -72.2648 },
  'el chalten': { country: 'Argentina', lat: -49.3315, lng: -72.8863 },
  bariloche: { country: 'Argentina', lat: -41.1335, lng: -71.3103 },
  'puerto natales': { country: 'Chile', lat: -51.7269, lng: -72.5061 },
  'punta arenas': { country: 'Chile', lat: -53.1638, lng: -70.9171 },
};

const REGION_ALIASES: Record<string, string> = {
  'swiss alps': 'swiss alps',
  'amalfi coast': 'amalfi coast',
  tuscany: 'tuscany',
  toscana: 'tuscany',
  patagonia: 'patagonia',
};

function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function keyOf(value: string): string {
  const folded = fold(value.split(',')[0] || value);
  return REGION_ALIASES[folded] ?? folded;
}

/** Towns a visitor can pick when they type a known region, coast, or range. */
export function regionTownsFor(name: string): ValidatedPlace[] | null {
  const listed = listedTownsForPlace(keyOf(name)) ?? listedTownsForPlace(name);
  if (!listed) return null;
  const towns: ValidatedPlace[] = [];
  for (const town of listed.towns) {
    const coord = TOWN_COORDS[fold(town)];
    if (!coord) continue;
    towns.push({
      place: town,
      name: town,
      country: coord.country,
      lat: coord.lat,
      lng: coord.lng,
    });
  }
  return towns.length ? towns : null;
}

const REGION_ADDRESS_TYPES = new Set(['state', 'region', 'province']);

/** Nominatim classes that are a real area, not a city or a building. */
export function isGeographicRegion(row: {
  class?: string;
  type?: string;
  addresstype?: string;
}): boolean {
  const kind = (row.class || '').toLowerCase();
  const type = (row.type || '').toLowerCase();
  const addressType = (row.addresstype || '').toLowerCase();
  if (kind === 'natural') {
    return ['mountain_range', 'cape', 'coastline', 'peninsula', 'archipelago', 'ridge', 'valley', 'peak'].includes(
      type
    );
  }
  if (kind === 'boundary') {
    if (['historic', 'national_park', 'protected_area', 'maritime'].includes(type)) return true;
    // Most cities come back as boundary/administrative. That alone is not a region.
    if (type === 'administrative' || type === 'state') {
      return REGION_ADDRESS_TYPES.has(addressType);
    }
    return false;
  }
  if (kind === 'place') {
    return ['state', 'region', 'country', 'continent', 'archipelago'].includes(type);
  }
  return false;
}
