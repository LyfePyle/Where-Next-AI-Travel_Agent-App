import { deriveBookingItems } from '@/lib/booking-items';
import { nearbyMajorAirport, ownAirportCode } from '@/lib/flight-airports';
import { resolveTripContext } from '@/lib/trip-context';
import { splitNightsAcrossStops } from '@/lib/trip-stop-scale';
import { tripTitleForSave } from '@/lib/trip-title';
import type { TripStop } from '@/types/trip';

function swissStop(id: string, city: string, lat: number, lng: number, startDate: string, endDate: string): TripStop {
  return {
    id,
    destination: `${city}, Switzerland`,
    city,
    country: 'Switzerland',
    lat,
    lng,
    startDate,
    endDate,
  };
}

const engelberg = swissStop('engelberg', 'Engelberg', 46.821, 8.401, '2027-04-03', '2027-04-08');
const lauterbrunnen = swissStop('lauterbrunnen', 'Lauterbrunnen', 46.594, 7.909, '2027-04-08', '2027-04-12');
const fiesch = swissStop('fiesch', 'Fiesch', 46.401, 8.136, '2027-04-12', '2027-04-16');

describe('swiss trip fixes', () => {
  it('flies into a nearby major airport and trains to a town with no airport', () => {
    expect(ownAirportCode('Engelberg, Switzerland')).toBeNull();
    expect(nearbyMajorAirport(46.821, 8.401, 'Switzerland')?.code).toBe('ZRH');
    const context = resolveTripContext({
      originLabel: 'Vancouver, British Columbia, Canada',
      originLat: 49.28,
      originLng: -123.12,
      stops: [engelberg, lauterbrunnen, fiesch],
    });
    const fly = context.legs.filter((leg) => leg.mode === 'fly');
    expect(fly[0]?.gateway).toBe('ZRH');
    expect(fly[fly.length - 1]?.gateway).toBe('ZRH');
    expect(fly[0]?.toLabel).toMatch(/Zurich/);
    expect(context.legs.some((leg) => leg.mode === 'train' && /Engelberg/.test(leg.toLabel))).toBe(true);
    expect(context.legs.some((leg) => leg.mode === 'train' && /Fiesch/.test(leg.fromLabel))).toBe(true);
  });

  it('keeps Bali on its own airport', () => {
    expect(ownAirportCode('Bali')).toBe('DPS');
    const context = resolveTripContext({
      originLabel: 'Vancouver, British Columbia, Canada',
      originLat: 49.28,
      originLng: -123.12,
      stops: [
        {
          id: 'bali',
          destination: 'Bali, Indonesia',
          city: 'Bali',
          country: 'Indonesia',
          lat: -8.65,
          lng: 115.22,
          startDate: '2027-04-01',
          endDate: '2027-04-21',
        },
      ],
    });
    expect(context.legs.every((leg) => leg.mode === 'fly')).toBe(true);
    expect(context.legs[0]?.gateway === 'DPS' || context.legs[0]?.toLabel.includes('Bali')).toBe(true);
  });

  it('gives every flight row a Find link with airport codes', () => {
    const rows = deriveBookingItems({
      stops: [engelberg, lauterbrunnen, fiesch],
      days: [],
      adults: 2,
      kids: 0,
      origin: 'Vancouver, British Columbia, Canada',
      originLat: 49.28,
      originLng: -123.12,
    });
    const flights = rows.filter((row) => row.kind === 'flights');
    expect(flights.length).toBeGreaterThan(0);
    for (const row of flights) {
      expect(row.link).toBe('flights');
      expect(row.destination).toMatch(/^[A-Z]{3}$/);
      expect(row.origin).toMatch(/^[A-Z]{3}$/);
    }
    expect(rows.some((row) => row.kind === 'train')).toBe(true);
    const leave = rows.find((row) => row.kind === 'train' && /Fiesch/.test(row.subtitle) && /Zurich/.test(row.subtitle));
    expect(leave?.startDate).toBe('2027-04-16');
  });

  it('names a Swiss Alps search after the region, not a missing stop', () => {
    expect(
      tripTitleForSave('Swiss Alps', [
        { city: 'Engelberg', country: 'Switzerland' },
        { city: 'Lauterbrunnen', country: 'Switzerland' },
        { city: 'Fiesch', country: 'Switzerland' },
      ])
    ).toBe('Swiss Alps Trip');
    expect(
      tripTitleForSave('Lucerne', [
        { city: 'Engelberg', country: 'Switzerland' },
        { city: 'Lauterbrunnen', country: 'Switzerland' },
        { city: 'Fiesch', country: 'Switzerland' },
      ])
    ).toBe('Switzerland Trip');
  });

  it('trims nights from the longest stop', () => {
    const swissNights = splitNightsAcrossStops(13, ['Lucerne', 'Interlaken', 'Zermatt']);
    expect(swissNights.reduce((sum, n) => sum + n, 0)).toBe(13);
    expect(Math.max(...swissNights) - Math.min(...swissNights)).toBeLessThanOrEqual(1);
    expect(Math.min(...swissNights)).toBeGreaterThanOrEqual(4);
    expect(splitNightsAcrossStops(20, ['Seminyak', 'Ubud', 'Amed'], 'Ubud').reduce((sum, n) => sum + n, 0)).toBe(20);
  });
});
