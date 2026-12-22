import { CURATED_DESTINATIONS, curatedPlaceNames, planTripHref } from '@/data/curated-destinations';
import { isRegionDestination } from '@/lib/home-trip-hints';
import { regionTownsFor } from '@/lib/region-places';
import { stopAlreadyConfirmed } from '@/lib/place-confirmation';
import { parsePlanTripSearchParams } from '@/lib/plan-trip-params';
import { validateDestinationInput } from '@/lib/validate-place';

jest.mock('@/lib/geocode-place', () => {
  const actual = jest.requireActual('@/lib/geocode-place');
  const towns: Record<string, { country: string; lat: number; lon: number }> = {
    lucerne: { country: 'Switzerland', lat: 47.0502, lon: 8.3093 },
    interlaken: { country: 'Switzerland', lat: 46.6863, lon: 7.8632 },
    zermatt: { country: 'Switzerland', lat: 46.0207, lon: 7.7491 },
    bali: { country: 'Indonesia', lat: -8.34, lon: 115.09 },
    tokyo: { country: 'Japan', lat: 35.68, lon: 139.69 },
    santorini: { country: 'Greece', lat: 36.39, lon: 25.46 },
    paris: { country: 'France', lat: 48.86, lon: 2.35 },
  };
  return {
    ...actual,
    searchPlaceCandidates: jest.fn(async (name: string) => {
      if (/zzzz|notaplace/i.test(name)) return [];
      const key = name.split(',')[0]?.trim().toLowerCase() || '';
      const hit = towns[key];
      if (!hit) return [];
      return [{ name: name.split(',')[0]?.trim() || name, country: hit.country, lat: hit.lat, lon: hit.lon, score: 400, source: 'nominatim' }];
    }),
    resolvePlace: jest.fn(async (name: string, country: string) => {
      const key = name.split(',')[0]?.trim().toLowerCase() || '';
      const hit = towns[key];
      if (!hit) return null;
      return { name: name.split(',')[0]?.trim() || name, country: country || hit.country, lat: hit.lat, lon: hit.lon, source: 'nominatim' };
    }),
  };
});

beforeEach(() => {
  (global.fetch as jest.Mock).mockImplementation(async (url: string) => {
    const href = String(url);
    if (!href.includes('nominatim')) {
      throw new Error(`unexpected fetch ${href}`);
    }
    const query = new URL(href).searchParams.get('q') || '';
    if (/dolomites/i.test(query)) {
      return {
        ok: true,
        json: async () => [
          {
            name: 'Dolomites',
            class: 'place',
            type: 'region',
            addresstype: 'region',
            lat: '46.4',
            lon: '11.8',
          },
        ],
      };
    }
    return { ok: true, json: async () => [] };
  });
});

describe('curated picks', () => {
  it('sends a place that validates for every card', async () => {
    const sent: string[] = [];
    for (const dest of CURATED_DESTINATIONS) {
      const names = curatedPlaceNames(dest);
      expect(names.length).toBeGreaterThan(0);
      const href = planTripHref(dest, new Date('2027-01-01T12:00:00.000Z'));
      const prefill = parsePlanTripSearchParams(
        new URLSearchParams(href.split('?')[1]),
        dest.vibes
      );
      for (const name of names) {
        sent.push(`${dest.id}: ${name}`);
        const confirmed = (prefill.stops ?? []).find((stop) => stop.destination === name);
        if (confirmed && stopAlreadyConfirmed(confirmed)) continue;
        if (isRegionDestination(name)) continue;
        const result = await validateDestinationInput(name);
        expect(result.ok).toBe(true);
      }
      expect(href.startsWith('/plan-trip?')).toBe(true);
    }
    expect(sent).toEqual([
      'swiss-alps: Lucerne, Switzerland',
      'swiss-alps: Interlaken, Switzerland',
      'swiss-alps: Zermatt, Switzerland',
      'bali: Bali, Indonesia',
      'tokyo: Tokyo, Japan',
      'santorini: Santorini, Greece',
      'iceland: Iceland',
      'morocco: Morocco',
      'paris: Paris, France',
    ]);
  });

  it('opens Swiss Alps as Lucerne, Interlaken, and Zermatt', () => {
    const swiss = CURATED_DESTINATIONS.find((dest) => dest.id === 'swiss-alps');
    const params = new URLSearchParams(planTripHref(swiss!, new Date('2027-01-01T12:00:00.000Z')).split('?')[1]);
    const stops = JSON.parse(params.get('stops') || '[]') as {
      destination: string;
      city: string;
      country: string;
      lat: number;
      lng: number;
    }[];
    expect(params.get('tripType')).toBe('multi');
    expect(params.get('tripDuration')).toBe('14');
    expect(stops.map((stop) => stop.destination)).toEqual([
      'Lucerne, Switzerland',
      'Interlaken, Switzerland',
      'Zermatt, Switzerland',
    ]);
    expect(stops.every((stop) => stopAlreadyConfirmed(stop))).toBe(true);
    expect(params.get('destination')).not.toBe('Swiss Alps');
  });
});

describe('region names', () => {
  it.each(['Swiss Alps', 'Amalfi Coast', 'Tuscany', 'Patagonia'])(
    'offers towns for %s instead of a dead end',
    async (name) => {
      const result = await validateDestinationInput(name);
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.region).toBe(true);
      expect(result.candidates?.length).toBeGreaterThanOrEqual(3);
      expect(regionTownsFor(name)?.length).toBeGreaterThanOrEqual(3);
    }
  );

  it('includes Chile towns when Patagonia is typed', async () => {
    const towns = regionTownsFor('Patagonia') ?? [];
    expect(towns.some((town) => town.country === 'Argentina')).toBe(true);
    expect(towns.some((town) => town.country === 'Chile')).toBe(true);
  });

  it('offers the area for a real region that is not on our list', async () => {
    const result = await validateDestinationInput('Dolomites');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.region).toBe(true);
  });

  it('keeps a helpful error for a name that matches nothing', async () => {
    const result = await validateDestinationInput('zzzznotaplace');
    expect(result.ok).toBe(false);
    if (result.ok || result.region) return;
    expect(result.error).toContain('zzzznotaplace');
    expect(result.error).toContain('Try a city or town');
    expect(result.error).not.toContain('Germany');
  });
});
