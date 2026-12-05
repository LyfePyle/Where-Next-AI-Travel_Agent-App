import { buildStopsFromSelection } from '@/lib/suggestion-drilldown';
import {
  FAR_APART_KM,
  mergeExtraStopsIntoGroups,
  parseNearbyPlaces,
  selectionIsFarApart,
} from '@/lib/nearby-places';
import type { TripStop } from '@/types/trip';

function stop(
  id: string,
  city: string,
  country: string,
  coords?: { lat: number; lng: number }
): TripStop {
  return {
    id,
    city,
    country,
    destination: `${city}, ${country}`,
    startDate: '',
    endDate: '',
    order: 0,
    ...coords,
  };
}

describe('parseNearbyPlaces', () => {
  it('reads name, country, reason and skips already-listed names', () => {
    const places = parseNearbyPlaces(
      {
        places: [
          { name: 'Bora Bora', country: 'French Polynesia', reason: 'Lagoon stay' },
          { city: 'Moorea', country: 'French Polynesia' },
          { name: 'Vaitape', country: 'French Polynesia', reason: 'already there' },
          { name: 'Missing country' },
        ],
      },
      ['Vaitape']
    );
    expect(places.map((p) => p.name)).toEqual(['Bora Bora', 'Moorea']);
    expect(places[0].reason).toBe('Lagoon stay');
    expect(places[1].country).toBe('French Polynesia');
  });

  it('caps at six places', () => {
    const places = parseNearbyPlaces({
      places: Array.from({ length: 10 }, (_, i) => ({
        name: `Isle ${i}`,
        country: 'Maldives',
        reason: 'atoll',
      })),
    });
    expect(places).toHaveLength(6);
  });
});

describe('selectionIsFarApart', () => {
  it('flags Victoria and the Maldives', () => {
    expect(
      selectionIsFarApart([
        stop('a', 'Victoria', 'Canada', { lat: 48.4284, lng: -123.3656 }),
        stop('b', 'Malé', 'Maldives', { lat: 4.1755, lng: 73.5093 }),
      ])
    ).toBe(true);
  });

  it('does not flag a Europe tour', () => {
    expect(
      selectionIsFarApart([
        stop('a', 'Paris', 'France', { lat: 48.8566, lng: 2.3522 }),
        stop('b', 'Rome', 'Italy', { lat: 41.9028, lng: 12.4964 }),
        stop('c', 'Barcelona', 'Spain', { lat: 41.3874, lng: 2.1686 }),
      ])
    ).toBe(false);
  });

  it('flags Victoria and the Maldives before either stop is pinned', () => {
    expect(
      selectionIsFarApart([
        stop('a', 'Victoria', 'Canada'),
        stop('b', 'Malé', 'Maldives'),
      ])
    ).toBe(true);
  });

  it('does not flag an unpinned Europe tour', () => {
    expect(
      selectionIsFarApart([
        stop('a', 'Paris', 'France'),
        stop('b', 'Rome', 'Italy'),
        stop('c', 'Barcelona', 'Spain'),
      ])
    ).toBe(false);
  });

  it('does not flag French Polynesia islands', () => {
    expect(
      selectionIsFarApart([
        stop('a', 'Vaitape', 'French Polynesia', { lat: -16.507, lng: -151.749 }),
        stop('b', 'Bora Bora', 'French Polynesia', { lat: -16.5004, lng: -151.7415 }),
      ])
    ).toBe(false);
  });

  it('uses the 4000km threshold', () => {
    expect(FAR_APART_KM).toBe(4000);
  });
});

describe('mergeExtraStopsIntoGroups', () => {
  it('appends a nearby stop to the matching country group', () => {
    const groups = mergeExtraStopsIntoGroups(
      [
        {
          country: 'French Polynesia',
          stops: [stop('city-0', 'Vaitape', 'French Polynesia')],
        },
      ],
      [stop('nearby-bora-bora', 'Bora Bora', 'French Polynesia', { lat: -16.5, lng: -151.74 })]
    );
    expect(groups[0].stops.map((s) => s.city)).toEqual(['Vaitape', 'Bora Bora']);
  });

  it('even-splits nights when an added stop is part of the save', () => {
    const groups = mergeExtraStopsIntoGroups(
      [
        {
          country: 'French Polynesia',
          stops: [
            stop('city-0', 'Vaitape', 'French Polynesia'),
            stop('city-1', 'Papeete', 'French Polynesia'),
          ],
        },
      ],
      [stop('nearby-bora-bora', 'Bora Bora', 'French Polynesia')]
    );
    const built = buildStopsFromSelection(
      groups,
      new Set(['city-0', 'city-1', 'nearby-bora-bora']),
      null,
      '2026-06-01',
      '2026-06-08'
    );
    expect(built?.map((s) => s.city)).toEqual(['Vaitape', 'Papeete', 'Bora Bora']);
    expect(built?.map((s) => s.nights)).toEqual([3, 2, 2]);
    expect(built?.every((s) => s.country === 'French Polynesia')).toBe(true);
  });
});
