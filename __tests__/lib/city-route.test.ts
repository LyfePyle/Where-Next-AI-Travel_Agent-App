import { buildStopsFromSelection } from '@/lib/suggestion-drilldown';
import { orderCitiesByRoute, orderWithLock, reorderIds } from '@/lib/city-route';
import type { TripStop } from '@/types/trip';

function city(
  id: string,
  name: string,
  lat?: number,
  lng?: number
): TripStop {
  return {
    id,
    city: name,
    country: 'Thailand',
    destination: `${name}, Thailand`,
    startDate: '',
    endDate: '',
    order: 0,
    ...(lat != null && lng != null ? { lat, lng } : {}),
  };
}

describe('city route order', () => {
  const kohLanta = city('lanta', 'Koh Lanta', 7.624, 99.035);
  const bangkok = city('bkk', 'Bangkok', 13.756, 100.502);
  const krabi = city('krabi', 'Krabi', 8.086, 98.906);

  it('starts at Bangkok and then walks to the nearest city', () => {
    const route = orderCitiesByRoute([kohLanta, bangkok, krabi]);
    expect(route.map((stop) => stop.city)).toEqual(['Bangkok', 'Krabi', 'Koh Lanta']);
  });

  it('slots a city next to Bangkok instead of leaving it last', () => {
    const route = orderCitiesByRoute([
      bangkok,
      city('cm', 'Chiang Mai', 18.788, 98.985),
      city('lanta', 'Koh Lanta', 7.535, 99.038),
      city('kan', 'Kanchanaburi', 14.022, 99.532),
    ]);
    expect(route.map((stop) => stop.city).slice(0, 2)).toEqual(['Bangkok', 'Kanchanaburi']);
  });

  it('puts the arrival city first even before the other coordinates arrive', () => {
    const route = orderCitiesByRoute([
      city('lanta', 'Koh Lanta'),
      city('bkk', 'Bangkok'),
      city('krabi', 'Krabi'),
    ]);
    expect(route[0].city).toBe('Bangkok');
  });

  it('keeps a dragged order and appends a newly added city', () => {
    const stops = [krabi, kohLanta, bangkok];
    expect(orderWithLock(['krabi', 'lanta'], stops)).toEqual(['krabi', 'lanta', 'bkk']);
    expect(reorderIds(['bkk', 'krabi', 'lanta'], 'lanta', 'bkk')).toEqual([
      'lanta',
      'bkk',
      'krabi',
    ]);
  });

  it('splits nights in the routed order', () => {
    const groups = [
      {
        country: 'Thailand',
        stops: [kohLanta, bangkok, krabi],
      },
    ];
    const built = buildStopsFromSelection(
      groups,
      new Set(['lanta', 'bkk', 'krabi']),
      null,
      '2027-09-17',
      '2027-10-01',
      ['bkk', 'krabi', 'lanta']
    );
    expect(built?.map((stop) => stop.city)).toEqual(['Bangkok', 'Krabi', 'Koh Lanta']);
    expect(built?.map((stop) => stop.nights)).toEqual([5, 5, 4]);
  });

  it('orders Bali stops so the boat port sits just before Nusa Penida', () => {
    const bali = (id: string, name: string, lat: number, lng: number): TripStop => ({
      id,
      city: name,
      country: 'Indonesia',
      destination: `${name}, Indonesia`,
      startDate: '',
      endDate: '',
      order: 0,
      lat,
      lng,
    });
    const route = orderCitiesByRoute([
      bali('sanur', 'Sanur', -8.708, 115.263),
      bali('penida', 'Nusa Penida', -8.727, 115.544),
      bali('seminyak', 'Seminyak', -8.6913, 115.168),
      bali('ubud', 'Ubud', -8.5069, 115.2625),
    ]);
    expect(route.map((stop) => stop.city)).toEqual(['Seminyak', 'Ubud', 'Sanur', 'Nusa Penida']);
  });
});
