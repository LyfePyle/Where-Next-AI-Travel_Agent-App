import { crossingBetweenPoints, landmassesConnected } from '@/lib/landmass';
import { setCrossingComputer, setLandmassLinkComputer } from '@/lib/land-crossing';
import '@/lib/land-crossing-server';
import { deriveBookingItems } from '@/lib/booking-items';
import { liveSiteMode, resolveTripContext, suggestBetween } from '@/lib/trip-context';
import type { TripStop } from '@/types/trip';

function stop(id: string, city: string, country: string, lat?: number, lng?: number): TripStop {
  return {
    id,
    city,
    country,
    destination: `${city}, ${country}`,
    lat,
    lng,
    startDate: '2027-06-01',
    endDate: '2027-06-05',
  };
}

type Place = { city: string; country: string; lat: number; lng: number };

function modeBetween(from: Place, to: Place): string {
  const context = resolveTripContext({
    originLabel: `${from.city}, ${from.country}`,
    originLat: from.lat,
    originLng: from.lng,
    stops: [stop('to', to.city, to.country, to.lat, to.lng)],
  });
  const hop = context.legs.find((leg) => leg.fromLabel.startsWith(from.city) && leg.toLabel.startsWith(to.city));
  return hop?.mode ?? context.legs.map((leg) => `${leg.mode}:${leg.fromLabel.split(',')[0]}→${leg.toLabel.split(',')[0]}`).join(',') ?? 'none';
}

const NAMED: Array<{ from: Place; to: Place; want: string | string[] }> = [
  { from: { city: 'Reykjavik', country: 'Iceland', lat: 64.1466, lng: -21.9426 }, to: { city: 'Vik', country: 'Iceland', lat: 63.4186, lng: -19.006 }, want: 'drive' },
  { from: { city: 'Reykjavik', country: 'Iceland', lat: 64.1466, lng: -21.9426 }, to: { city: 'Akureyri', country: 'Iceland', lat: 65.6885, lng: -18.1262 }, want: ['drive', 'fly'] },
  { from: { city: 'New York', country: 'United States', lat: 40.7128, lng: -74.006 }, to: { city: 'Boston', country: 'United States', lat: 42.3601, lng: -71.0589 }, want: ['train', 'drive'] },
  { from: { city: 'Zadar', country: 'Croatia', lat: 44.1194, lng: 15.2314 }, to: { city: 'Split', country: 'Croatia', lat: 43.5081, lng: 16.4402 }, want: 'bus' },
  { from: { city: 'Split', country: 'Croatia', lat: 43.5081, lng: 16.4402 }, to: { city: 'Zadar', country: 'Croatia', lat: 44.1194, lng: 15.2314 }, want: 'bus' },
  { from: { city: 'Honolulu', country: 'United States', lat: 21.3069, lng: -157.8583 }, to: { city: 'Maui', country: 'United States', lat: 20.7984, lng: -156.3319 }, want: 'fly' },
  { from: { city: 'Halifax', country: 'Canada', lat: 44.6488, lng: -63.5752 }, to: { city: 'Charlottetown', country: 'Canada', lat: 46.2382, lng: -63.1311 }, want: 'drive' },
  { from: { city: 'Sorrento', country: 'Italy', lat: 40.6263, lng: 14.3758 }, to: { city: 'Positano', country: 'Italy', lat: 40.628, lng: 14.485 }, want: ['bus', 'ferry'] },
  { from: { city: 'Positano', country: 'Italy', lat: 40.628, lng: 14.485 }, to: { city: 'Amalfi', country: 'Italy', lat: 40.634, lng: 14.603 }, want: ['bus', 'ferry'] },
  { from: { city: 'Sorrento', country: 'Italy', lat: 40.6263, lng: 14.3758 }, to: { city: 'Ravello', country: 'Italy', lat: 40.649, lng: 14.612 }, want: ['bus', 'ferry'] },
  { from: { city: 'Amalfi', country: 'Italy', lat: 40.634, lng: 14.603 }, to: { city: 'Praiano', country: 'Italy', lat: 40.612, lng: 14.524 }, want: ['bus', 'ferry'] },
  { from: { city: 'Athens', country: 'Greece', lat: 37.9838, lng: 23.7275 }, to: { city: 'Mykonos', country: 'Greece', lat: 37.4467, lng: 25.3289 }, want: ['ferry', 'fly'] },
  { from: { city: 'Valletta', country: 'Malta', lat: 35.8989, lng: 14.5146 }, to: { city: 'Mdina', country: 'Malta', lat: 35.8881, lng: 14.4031 }, want: ['drive', 'bus', 'fly'] },
  { from: { city: 'Nicosia', country: 'Cyprus', lat: 35.1856, lng: 33.3823 }, to: { city: 'Limassol', country: 'Cyprus', lat: 34.7071, lng: 33.0226 }, want: ['drive', 'bus', 'fly'] },
  { from: { city: 'Tirana', country: 'Albania', lat: 41.3275, lng: 19.8187 }, to: { city: 'Durres', country: 'Albania', lat: 41.3231, lng: 19.4414 }, want: ['drive', 'bus', 'fly'] },
  { from: { city: 'Dubrovnik', country: 'Croatia', lat: 42.6507, lng: 18.0944 }, to: { city: 'Split', country: 'Croatia', lat: 43.5081, lng: 16.4402 }, want: ['drive', 'bus', 'fly'] },
  { from: { city: 'Portree', country: 'United Kingdom', lat: 57.4125, lng: -6.1942 }, to: { city: 'Inverness', country: 'United Kingdom', lat: 57.4778, lng: -4.2247 }, want: 'bus' },
  { from: { city: 'Inverness', country: 'United Kingdom', lat: 57.4778, lng: -4.2247 }, to: { city: 'Portree', country: 'United Kingdom', lat: 57.4125, lng: -6.1942 }, want: 'bus' },
  { from: { city: 'Phuket', country: 'Thailand', lat: 7.8804, lng: 98.3923 }, to: { city: 'Krabi', country: 'Thailand', lat: 8.0863, lng: 98.9063 }, want: ['drive', 'bus'] },
  { from: { city: 'Madrid', country: 'Spain', lat: 40.4168, lng: -3.7038 }, to: { city: 'Berlin', country: 'Germany', lat: 52.52, lng: 13.405 }, want: 'fly' },
  { from: { city: 'Vancouver', country: 'Canada', lat: 49.2827, lng: -123.1207 }, to: { city: 'Portland', country: 'United States', lat: 45.5152, lng: -122.6784 }, want: ['fly', 'drive'] },
  { from: { city: 'Bangkok', country: 'Thailand', lat: 13.7563, lng: 100.5018 }, to: { city: 'Koh Samui', country: 'Thailand', lat: 9.512, lng: 100.0136 }, want: ['ferry', 'fly'] },
  { from: { city: 'London', country: 'United Kingdom', lat: 51.5074, lng: -0.1278 }, to: { city: 'Paris', country: 'France', lat: 48.8566, lng: 2.3522 }, want: 'train' },
  { from: { city: 'Dublin', country: 'Ireland', lat: 53.3498, lng: -6.2603 }, to: { city: 'Belfast', country: 'United Kingdom', lat: 54.5973, lng: -5.9301 }, want: ['train', 'drive', 'bus'] },
  { from: { city: 'Bangkok', country: 'Thailand', lat: 13.7563, lng: 100.5018 }, to: { city: 'Siem Reap', country: 'Cambodia', lat: 13.3633, lng: 103.8564 }, want: 'bus' },
];

describe('shrunk landmass legs', () => {
  it('links Skye, Prince Edward Island, and Phuket to the mainland', () => {
    expect(landmassesConnected({ lat: 57.4125, lng: -6.1942 }, { lat: 57.4778, lng: -4.2247 })).toBe(true);
    expect(landmassesConnected({ lat: 44.6488, lng: -63.5752 }, { lat: 46.2382, lng: -63.1311 })).toBe(true);
    expect(landmassesConnected({ lat: 7.8804, lng: 98.3923 }, { lat: 8.0863, lng: 98.9063 })).toBe(true);
    expect(landmassesConnected({ lat: 37.9838, lng: 23.7275 }, { lat: 37.4467, lng: 25.3289 })).toBe(false);
  });

  it('matches the named routes and keeps flight rows when the airport is unknown', () => {
    const rows = NAMED.map((route) => ({
      route: `${route.from.city} → ${route.to.city}`,
      mode: modeBetween(route.from, route.to),
      want: route.want,
    }));
    // eslint-disable-next-line no-console
    console.log(rows.map((row) => `${row.route}\t${row.mode}`).join('\n'));
    for (const row of rows) {
      const allowed = Array.isArray(row.want) ? row.want : [row.want];
      expect(allowed).toContain(row.mode);
    }

    const missing = resolveTripContext({
      originLabel: 'Venice, Italy',
      stops: [stop('bol', 'Bologna', 'Italy')],
    });
    expect(missing.legs.some((leg) => leg.mode === 'fly')).toBe(false);
    expect(missing.legs[0]?.mode).toBe(
      liveSiteMode(suggestBetween('Venice, Italy', 'Bologna, Italy', 'venice→bol'), { label: 'Venice, Italy' }, { label: 'Bologna, Italy' }).mode
    );

    const madridBerlin = resolveTripContext({
      originLabel: 'Madrid, Spain',
      originLat: 40.4168,
      originLng: -3.7038,
      stops: [stop('ber', 'Berlin', 'Germany', 52.52, 13.405)],
    });
    expect(madridBerlin.legs[0].mode).toBe('fly');
    expect(madridBerlin.legs[0].gateway).not.toBe('MAD');
    const bookings = deriveBookingItems({
      stops: [stop('ber', 'Berlin', 'Germany', 52.52, 13.405)],
      days: [],
      adults: 2,
      kids: 0,
      origin: 'Madrid, Spain',
      originLat: 40.4168,
      originLng: -3.7038,
    });
    expect(bookings.some((item) => item.kind === 'flights' && item.link === 'flights')).toBe(true);
  });

  it('keeps the live-site mode when the landmass answer is missing', () => {
    setCrossingComputer(null);
    setLandmassLinkComputer(null);
    const hop = resolveTripContext({
      originLabel: 'Venice, Italy',
      originLat: 45.4408,
      originLng: 12.3155,
      stops: [stop('bol', 'Bologna', 'Italy', 44.4949, 11.3426)],
    });
    const live = liveSiteMode(
      suggestBetween('Venice, Italy', 'Bologna, Italy', hop.legs[0].id),
      { label: 'Venice, Italy', lat: 45.4408, lng: 12.3155 },
      { label: 'Bologna, Italy', lat: 44.4949, lng: 11.3426 }
    );
    expect(hop.legs[0].mode).toBe(live.mode);
    expect(hop.legs[0].mode).not.toBe('fly');
    setCrossingComputer(crossingBetweenPoints);
    setLandmassLinkComputer(landmassesConnected);
  });
});
