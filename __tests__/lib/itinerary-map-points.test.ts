import { itineraryDayMapPoints, mapPointIdForBlock } from '@/lib/itinerary-map-points';
import type { ItineraryBlock } from '@/types/itinerary';

const PARIS_PIN = { lat: 48.8566, lon: 2.3522, city: 'Paris' };

function block(
  partial: Partial<ItineraryBlock> & { id: string; title: string }
): ItineraryBlock {
  return {
    time_of_day: 'morning',
    description: '',
    ...partial,
  };
}

describe('itineraryDayMapPoints', () => {
  it('plots located blocks and skips the city pin when every block has coords', () => {
    const points = itineraryDayMapPoints(
      {
        id: 'day-1',
        blocks: [
          block({
            id: 'a',
            title: 'Louvre',
            time_of_day: 'afternoon',
            lat: 48.86,
            lng: 2.337,
          }),
          block({ id: 'b', title: 'Sacré-Cœur', lat: 48.8867, lng: 2.3431 }),
        ],
      },
      PARIS_PIN
    );

    expect(points.map((p) => p.kind)).toEqual(['block', 'block']);
    expect(points[0]).toMatchObject({ id: 'b', order: 1 });
    expect(points[1]).toMatchObject({ id: 'a', order: 2 });
  });

  it('adds one city pin when any block is missing coords', () => {
    const points = itineraryDayMapPoints(
      {
        id: 'day-2',
        blocks: [
          block({ id: 'a', title: 'Louvre', lat: 48.86, lng: 2.337 }),
          block({ id: 'b', title: 'Easy first dinner' }),
        ],
      },
      PARIS_PIN
    );

    expect(points).toHaveLength(2);
    expect(points.some((p) => p.kind === 'city' && p.id === 'city-day-2')).toBe(true);
    expect(points.some((p) => p.kind === 'block' && p.id === 'a')).toBe(true);
  });

  it('falls back to only the city pin when the day has no located blocks', () => {
    const points = itineraryDayMapPoints(
      {
        id: 'day-old',
        blocks: [block({ id: 'x', title: 'Wander the neighborhood' })],
      },
      PARIS_PIN
    );

    expect(points).toEqual([
      {
        id: 'city-day-old',
        lat: 48.8566,
        lng: 2.3522,
        label: 'Paris',
        sublabel: 'City center',
        kind: 'city',
      },
    ]);
  });

  it('keeps day 8 and days 12-15 pins, and drops an Oaxaca pin on a Puerto day', () => {
    const day8 = itineraryDayMapPoints(
      {
        id: 'day-8',
        blocks: [
          block({
            id: 'market',
            title: 'Breakfast at Mercado de Tlacolula',
            lat: 16.9543088,
            lng: -96.4785439,
          }),
          block({
            id: 'hierve',
            title: 'Relax at Hierve el Agua',
            lat: 16.8678,
            lng: -96.2682,
          }),
        ],
      },
      { lat: 16.955778, lon: -96.4757598, city: 'Tlacolula' },
      { lat: 16.955778, lng: -96.4757598 },
      [
        { lat: 17.0604663, lng: -96.7253575 },
        { lat: 15.8693331, lng: -97.0726428 },
        { lat: 15.6661137, lng: -96.5446368 },
      ]
    );
    expect(day8.map((point) => point.id)).toEqual(['market', 'hierve']);

    const day12 = itineraryDayMapPoints(
      {
        id: 'day-12',
        blocks: [
          block({
            id: 'termita',
            title: 'Lunch at La Termita',
            lat: 15.6654872,
            lng: -96.544712,
          }),
          block({
            id: 'beach',
            title: 'Sunset at Playa San Agustinillo',
            lat: 15.663,
            lng: -96.554,
          }),
        ],
      },
      { lat: 15.6661137, lon: -96.5446368, city: 'San Agustinillo' },
      { lat: 15.6661137, lng: -96.5446368 },
      [
        { lat: 17.0604663, lng: -96.7253575 },
        { lat: 16.955778, lng: -96.4757598 },
        { lat: 15.8693331, lng: -97.0726428 },
      ]
    );
    expect(day12.map((point) => point.id)).toEqual(['termita', 'beach']);

    const puertoWithOaxaca = itineraryDayMapPoints(
      {
        id: 'day-9',
        blocks: [
          block({
            id: 'wrong-oaxaca',
            title: 'Explore Mercado Benito Juárez',
            lat: 17.0589356,
            lng: -96.7266807,
          }),
        ],
      },
      { lat: 15.8693331, lon: -97.0726428, city: 'Puerto Escondido' },
      { lat: 15.8693331, lng: -97.0726428 },
      [
        { lat: 17.0604663, lng: -96.7253575 },
        { lat: 16.955778, lng: -96.4757598 },
        { lat: 15.6661137, lng: -96.5446368 },
      ]
    );
    expect(puertoWithOaxaca).toEqual([
      {
        id: 'city-day-9',
        lat: 15.8693331,
        lng: -97.0726428,
        label: 'Puerto Escondido',
        sublabel: 'City center',
        kind: 'city',
      },
    ]);
  });

  it('drops a Puerto Escondido pin from an Oaxaca day and falls back to Oaxaca', () => {
    const points = itineraryDayMapPoints(
      {
        id: 'day-oaxaca',
        blocks: [
          block({
            id: 'wrong-coast',
            title: 'Playa Zicatela',
            lat: 15.853,
            lng: -97.067,
          }),
        ],
      },
      { lat: 17.0605, lon: -96.7254, city: 'Oaxaca City' },
      { lat: 17.0605, lng: -96.7254 }
    );

    expect(points).toEqual([
      {
        id: 'city-day-oaxaca',
        lat: 17.0605,
        lng: -96.7254,
        label: 'Oaxaca City',
        sublabel: 'City center',
        kind: 'city',
      },
    ]);
  });

  it('drops a block pin in another country when the stop has stored coordinates', () => {
    const points = itineraryDayMapPoints(
      {
        id: 'day-dom',
        blocks: [
          block({
            id: 'wrong',
            title: 'Dominical beach',
            lat: 19.43,
            lng: -99.13,
          }),
        ],
      },
      { lat: 9.254, lon: -83.861, city: 'Dominical' },
      { lat: 9.254, lng: -83.861 }
    );

    expect(points).toEqual([
      {
        id: 'city-day-dom',
        lat: 9.254,
        lng: -83.861,
        label: 'Dominical',
        sublabel: 'City center',
        kind: 'city',
      },
    ]);
  });

  it('returns an empty list when there is no day and no city pin', () => {
    expect(itineraryDayMapPoints(null, null)).toEqual([]);
  });
});

describe('mapPointIdForBlock', () => {
  it('uses the block id when the block has coords', () => {
    expect(
      mapPointIdForBlock(
        { id: 'day-1' },
        { id: 'blk-a', lat: 48.86, lng: 2.33 }
      )
    ).toBe('blk-a');
  });

  it('uses the shared city pin when the block has no coords', () => {
    expect(mapPointIdForBlock({ id: 'day-2' }, { id: 'blk-b' })).toBe('city-day-2');
  });
});
