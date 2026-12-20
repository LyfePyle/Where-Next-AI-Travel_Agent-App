import { parseReturnCity, returnCityFromTrip, settleReturnStop } from '@/lib/return-city';
import { resolveTripContext } from '@/lib/trip-context';
import { normalizeFromTrips } from '@/lib/trip-normalize';
import { nightsAdjustedNote, normalizeStop, prepareStopsForSave, validateStopsForSave } from '@/lib/trip-stops';
import { suggestionsFromPhoton } from '@/lib/place-suggest';
import type { TripStop } from '@/types/trip';

function stop(
  id: string,
  city: string,
  country: string,
  nights: number,
  start: string,
  end: string,
  lat?: number,
  lng?: number
): TripStop {
  return { id, city, country, destination: `${city}, ${country}`, nights, startDate: start, endDate: end, lat, lng };
}

describe('return city', () => {
  it('reads fly home from the notes', () => {
    expect(parseReturnCity('no cars, flights from budapest return')).toBe('Budapest');
    expect(parseReturnCity('fly home from Budapest')).toBe('Budapest');
    expect(parseReturnCity('return from Vienna')).toBe('Vienna');
  });

  it('turns a last Budapest with 1 night into the flight home', () => {
    const settled = settleReturnStop(
      [
        stop('b', 'Budapest', 'Hungary', 4, '2027-01-16', '2027-01-20'),
        stop('r', 'Bratislava', 'Slovakia', 3, '2027-01-20', '2027-01-23'),
        stop('v', 'Vienna', 'Austria', 2, '2027-01-23', '2027-01-25'),
        stop('b2', 'Budapest', 'Hungary', 1, '2027-01-25', '2027-01-26'),
      ],
      '2027-01-16'
    );
    expect(settled.stops.map((item) => item.city)).toEqual(['Budapest', 'Bratislava', 'Vienna']);
    expect(settled.stops.reduce((sum, item) => sum + (item.nights ?? 0), 0)).toBe(10);
    expect(settled.returnFrom?.city).toBe('Budapest');
    expect(settled.note).toBe("We'll fly you home from Budapest.");
  });

  it('turns a last Budapest with 0 nights into the flight home', () => {
    const settled = settleReturnStop(
      [
        stop('b', 'Budapest', 'Hungary', 4, '2027-01-16', '2027-01-20'),
        stop('r', 'Bratislava', 'Slovakia', 2, '2027-01-20', '2027-01-22'),
        stop('v', 'Vienna', 'Austria', 4, '2027-01-22', '2027-01-26'),
        stop('b2', 'Budapest', 'Hungary', 0, '2027-01-26', '2027-01-26'),
      ],
      '2027-01-16'
    );
    expect(settled.stops).toHaveLength(3);
    expect(settled.stops.reduce((sum, item) => sum + (item.nights ?? 0), 0)).toBe(10);
    expect(settled.note).toBe("We'll fly you home from Budapest.");
  });

  it('adds a train to the return city and a flight home from there', () => {
    const context = resolveTripContext({
      originLabel: 'Vancouver, Canada',
      originLat: 49.28,
      originLng: -123.12,
      stops: [
        stop('b', 'Budapest', 'Hungary', 4, '2027-01-16', '2027-01-20', 47.4979, 19.0402),
        stop('r', 'Bratislava', 'Slovakia', 2, '2027-01-20', '2027-01-22', 48.1486, 17.1077),
        stop('v', 'Vienna', 'Austria', 4, '2027-01-22', '2027-01-26', 48.2082, 16.3738),
      ],
      returnFrom: { city: 'Budapest', country: 'Hungary', lat: 47.4979, lng: 19.0402 },
    });
    const tail = context.legs.slice(-2).map((leg) => [leg.fromLabel.split(',')[0], leg.toLabel.split(',')[0], leg.mode]);
    expect(tail[0]).toEqual(['Vienna', 'Budapest', 'train']);
    expect(tail[1][0]).toBe('Budapest');
    expect(tail[1][2]).toBe('fly');
  });

  it('refuses nights that do not add up to the trip', () => {
    const result = validateStopsForSave([
      stop('b', 'Budapest', 'Hungary', 4, '2027-01-16', '2027-01-20'),
      stop('r', 'Bratislava', 'Slovakia', 2, '2027-01-20', '2027-01-22'),
      stop('v', 'Vienna', 'Austria', 4, '2027-01-22', '2027-01-26'),
    ]);
    expect(result.ok).toBe(true);
    const broken = validateStopsForSave([
      stop('b', 'Budapest', 'Hungary', 4, '2027-01-16', '2027-01-20'),
      stop('r', 'Bratislava', 'Slovakia', 3, '2027-01-20', '2027-01-23'),
      stop('v', 'Vienna', 'Austria', 6, '2027-01-23', '2027-01-26'),
    ]);
    expect(broken.ok).toBe(false);
  });

  it('puts a nights mismatch on the last stop when saving', () => {
    const prepared = prepareStopsForSave([
      stop('b', 'Budapest', 'Hungary', 4, '2027-01-16', '2027-01-20'),
      stop('r', 'Bratislava', 'Slovakia', 3, '2027-01-20', '2027-01-23'),
      stop('v', 'Vienna', 'Austria', 6, '2027-01-23', '2027-01-26'),
    ]);
    expect(prepared.ok).toBe(true);
    expect(prepared.stops?.map((item) => item.nights)).toEqual([4, 3, 3]);
    expect(prepared.stops?.[2].endDate).toBe('2027-01-26');
    expect(
      nightsAdjustedNote(
        [
          stop('b', 'Budapest', 'Hungary', 4, '2027-01-16', '2027-01-20'),
          stop('r', 'Bratislava', 'Slovakia', 3, '2027-01-20', '2027-01-23'),
          stop('v', 'Vienna', 'Austria', 6, '2027-01-23', '2027-01-26'),
        ],
        prepared.stops ?? []
      )
    ).toBe('We adjusted Vienna from 6 to 3 nights so your stops match your dates.');
  });

  it('asks when the last stop cannot absorb the nights difference', () => {
    const prepared = prepareStopsForSave([
      stop('b', 'Budapest', 'Hungary', 8, '2027-01-16', '2027-01-18'),
      stop('v', 'Vienna', 'Austria', 1, '2027-01-18', '2027-01-19'),
    ]);
    expect(prepared.ok).toBe(false);
    expect(prepared.errors._form).toMatch(/Change the last stop so the nights match/);
  });

  it('refuses the same city twice in a row', () => {
    const result = validateStopsForSave([
      stop('b', 'Budapest', 'Hungary', 4, '2027-01-16', '2027-01-20'),
      stop('b2', 'Budapest', 'Hungary', 6, '2027-01-20', '2027-01-26'),
    ]);
    expect(result.ok).toBe(false);
  });

  it('shows a stop as city and country', () => {
    const saved = normalizeStop(
      {
        id: 'r',
        destination: 'Bratislava, Region of Bratislava, Slovakia',
        city: 'Bratislava',
        country: 'Slovakia',
        startDate: '2027-01-20',
        endDate: '2027-01-22',
        nights: 2,
      },
      0
    );
    expect(saved?.destination).toBe('Bratislava, Slovakia');
  });

  it('does not offer the zoo or the Danube heritage site as a stop', () => {
    const hits = suggestionsFromPhoton([
      {
        geometry: { coordinates: [19.04, 47.5] },
        properties: { name: 'Budapest', country: 'Hungary', osm_key: 'place', osm_value: 'city' },
      },
      {
        geometry: { coordinates: [19.08, 47.52] },
        properties: {
          name: 'Budapest Zoo & Botanical Garden',
          country: 'Hungary',
          osm_key: 'leisure',
          osm_value: 'nature_reserve',
        },
      },
      {
        geometry: { coordinates: [19.04, 47.5] },
        properties: {
          name: 'Budapest, including the Banks of the Danube, the Buda Castle Quarter and Andrássy Avenue',
          country: 'Hungary',
          osm_key: 'boundary',
          osm_value: 'protected_area',
        },
      },
    ]);
    expect(hits.map((hit) => hit.city)).toEqual(['Budapest']);
  });

  it('keeps a national park as a stop', () => {
    const hits = suggestionsFromPhoton([
      {
        geometry: { coordinates: [111.9, -2.8] },
        properties: {
          name: 'Tanjung Puting National Park',
          country: 'Indonesia',
          osm_key: 'boundary',
          osm_value: 'national_park',
        },
      },
    ]);
    expect(hits.map((hit) => hit.city)).toEqual(['Tanjung Puting National Park']);
  });

  it('keeps the return city when a saved trip is loaded', () => {
    const trip = normalizeFromTrips({
      id: 'trip-1',
      title: 'Budapest Trip',
      destination: 'Budapest, Hungary → Bratislava, Slovakia → Vienna, Austria',
      preferences: {
        additionalDetails: 'no cars, flights from budapest return',
        returnFrom: { city: 'Budapest', country: 'Hungary', lat: 47.4979, lng: 19.0402 },
      },
    });
    expect(returnCityFromTrip(trip)?.city).toBe('Budapest');
  });
});
