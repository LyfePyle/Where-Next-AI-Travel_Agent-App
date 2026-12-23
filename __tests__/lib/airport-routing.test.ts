import https from 'node:https';
import { deriveBookingItems } from '@/lib/booking-items';
import { ensureFlightableCities, nearbyMajorAirport, ownAirportCode } from '@/lib/flight-airports';
import { ownFlightableCity } from '@/lib/nearest-airport';
import { countryNameToIso } from '@/lib/travelpayouts';
import { resolveTripContext } from '@/lib/trip-context';
import { sampleItineraries } from '@/content/sample-itineraries';
import type { TripStop } from '@/types/trip';

const PLACES: Array<{
  place: string;
  country: string;
  lat: number;
  lng: number;
  airport: string;
  ground: boolean;
}> = [
  { place: 'San Diego', country: 'United States', lat: 32.7157, lng: -117.1611, airport: 'SAN', ground: false },
  { place: 'Philadelphia', country: 'United States', lat: 39.9526, lng: -75.1652, airport: 'PHL', ground: false },
  { place: 'Brussels', country: 'Belgium', lat: 50.8503, lng: 4.3517, airport: 'BRU', ground: false },
  { place: 'Naples', country: 'Italy', lat: 40.8518, lng: 14.2681, airport: 'NAP', ground: false },
  { place: 'Ottawa', country: 'Canada', lat: 45.4215, lng: -75.6972, airport: 'YOW', ground: false },
  { place: 'Lisbon', country: 'Portugal', lat: 38.7223, lng: -9.1393, airport: 'LIS', ground: false },
  { place: 'Venice', country: 'Italy', lat: 45.4408, lng: 12.3155, airport: 'VCE', ground: false },
  { place: 'Munich', country: 'Germany', lat: 48.1351, lng: 11.582, airport: 'MUC', ground: false },
  { place: 'Nice', country: 'France', lat: 43.7102, lng: 7.262, airport: 'NCE', ground: false },
  { place: 'Osaka', country: 'Japan', lat: 34.6937, lng: 135.5023, airport: 'OSA', ground: false },
  { place: 'Kyoto', country: 'Japan', lat: 35.0116, lng: 135.7681, airport: 'OSA', ground: true },
  { place: 'Marrakesh', country: 'Morocco', lat: 31.6295, lng: -7.9811, airport: 'RAK', ground: false },
  { place: 'Florence', country: 'Italy', lat: 43.7696, lng: 11.2558, airport: 'FLR', ground: false },
  { place: 'Sorrento', country: 'Italy', lat: 40.6263, lng: 14.3758, airport: 'NAP', ground: true },
  { place: 'Mykonos', country: 'Greece', lat: 37.4467, lng: 25.3289, airport: 'JMK', ground: false },
  { place: 'Santorini', country: 'Greece', lat: 36.3932, lng: 25.4615, airport: 'JTR', ground: false },
  { place: 'Reykjavik', country: 'Iceland', lat: 64.1466, lng: -21.9426, airport: 'REK', ground: false },
  { place: 'Oaxaca', country: 'Mexico', lat: 17.0732, lng: -96.7266, airport: 'OAX', ground: false },
  { place: 'Puerto Escondido', country: 'Mexico', lat: 15.872, lng: -97.0767, airport: 'PXM', ground: false },
  { place: 'Halifax', country: 'Canada', lat: 44.6488, lng: -63.5752, airport: 'YHZ', ground: false },
  { place: 'Kelowna', country: 'Canada', lat: 49.888, lng: -119.496, airport: 'YLW', ground: false },
  { place: 'Tofino', country: 'Canada', lat: 49.153, lng: -125.907, airport: 'YAZ', ground: false },
  { place: 'Banff', country: 'Canada', lat: 51.1784, lng: -115.5708, airport: 'YYC', ground: true },
  { place: 'Engelberg', country: 'Switzerland', lat: 46.821, lng: 8.401, airport: 'ZRH', ground: true },
  { place: 'Zermatt', country: 'Switzerland', lat: 46.0207, lng: 7.7491, airport: 'GVA', ground: true },
  { place: 'Bali', country: 'Indonesia', lat: -8.65, lng: 115.22, airport: 'DPS', ground: false },
  { place: 'Labuan Bajo', country: 'Indonesia', lat: -8.496, lng: 119.887, airport: 'LBJ', ground: false },
  { place: 'Göreme', country: 'Turkey', lat: 38.6431, lng: 34.8289, airport: 'NAV', ground: true },
];

/** Towns on the sample routes that have no airport of their own. */
const SAMPLE_COORDS: Record<string, { lat: number; lng: number }> = {
  'Tanjung Puting National Park': { lat: -2.766, lng: 111.9 },
  Zipolite: { lat: 15.663, lng: -96.51 },
  'Koh Lanta': { lat: 7.624, lng: 99.078 },
  Interlaken: { lat: 46.686, lng: 7.863 },
  Sintra: { lat: 38.803, lng: -9.378 },
  Sorrento: { lat: 40.6263, lng: 14.3758 },
  Positano: { lat: 40.628, lng: 14.485 },
  Amalfi: { lat: 40.634, lng: 14.603 },
  Hakone: { lat: 35.232, lng: 139.107 },
  Kyoto: { lat: 35.0116, lng: 135.7681 },
  Göreme: { lat: 38.6431, lng: 34.8289 },
  Pamukkale: { lat: 37.921, lng: 29.121 },
};

function stopFor(row: (typeof PLACES)[number]): TripStop {
  return {
    id: 'stop-0',
    destination: `${row.place}, ${row.country}`,
    city: row.place,
    country: row.country,
    lat: row.lat,
    lng: row.lng,
    startDate: '2027-06-01',
    endDate: '2027-06-06',
  };
}

function sampleStop(
  name: string,
  country: string,
  index: number
): TripStop {
  const listed = ownFlightableCity(name, countryNameToIso(country));
  const fallback = SAMPLE_COORDS[name];
  return {
    id: `stop-${index}`,
    destination: `${name}, ${country}`,
    city: name,
    country,
    lat: listed?.lat ?? fallback?.lat,
    lng: listed?.lon ?? fallback?.lng,
    startDate: '2027-06-01',
    endDate: '2027-06-04',
  };
}

/** Jest replaces fetch with a mock. This test needs the real Travelpayouts list. */
function realFetch(input: RequestInfo | URL): Promise<Response> {
  const url = String(input);
  return new Promise((resolve, reject) => {
    https
      .get(url, { headers: { Accept: 'application/json' } }, (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(chunk as Buffer));
        res.on('end', () => {
          const body = Buffer.concat(chunks).toString('utf8');
          const status = res.statusCode ?? 500;
          resolve({
            ok: status >= 200 && status < 300,
            status,
            json: async () => JSON.parse(body),
          } as Response);
        });
      })
      .on('error', reject);
  });
}

describe('airport routing with the Travelpayouts list', () => {
  beforeAll(async () => {
    global.fetch = realFetch as unknown as typeof fetch;
    const cities = await ensureFlightableCities();
    expect(cities.length).toBeGreaterThan(200);
  }, 30000);

  it('routes each listed place to its own airport or a nearby major one', () => {
    const rows = PLACES.map((row) => {
      const label = `${row.place}, ${row.country}`;
      const own = ownAirportCode(label);
      const near = own ? null : nearbyMajorAirport(row.lat, row.lng, row.country);
      const airport = own || near?.code || '';
      const context = resolveTripContext({
        originLabel: 'Vancouver, British Columbia, Canada',
        originLat: 49.28,
        originLng: -123.12,
        stops: [stopFor(row)],
      });
      const ground = context.legs.find((leg) => leg.mode === 'train' || leg.mode === 'drive' || leg.mode === 'ferry');
      const bookings = deriveBookingItems({
        stops: [stopFor(row)],
        days: [],
        adults: 2,
        kids: 0,
        origin: 'Vancouver, British Columbia, Canada',
        originLat: 49.28,
        originLng: -123.12,
      });
      const flight = bookings.find((item) => item.kind === 'flights');
      const findShown = flight?.link === 'flights';
      const findCode = flight?.destination && /^[A-Z]{3}$/.test(flight.destination) ? flight.destination : '';
      return {
        place: row.place,
        airport,
        ground: ground ? `${ground.mode} ${ground.fromLabel.split(',')[0]} → ${ground.toLabel.split(',')[0]}` : 'none',
        find: findShown ? findCode || 'plain search' : 'missing',
        expectedAirport: row.airport,
        expectedGround: row.ground,
      };
    });
    console.log(
      ['place\tairport\tground leg\tFind', ...rows.map((row) => `${row.place}\t${row.airport}\t${row.ground}\t${row.find}`)].join(
        '\n'
      )
    );
    for (const row of rows) {
      expect(row.airport).toBe(row.expectedAirport);
      if (row.place === 'Kyoto') expect(row.ground.startsWith('train')).toBe(true);
      if (row.expectedGround) expect(row.ground).not.toBe('none');
      else if (row.find !== 'missing') expect(row.ground).toBe('none');
      if (row.find !== 'missing') expect(row.find).toBe(row.expectedAirport);
    }
  });

  it('gives every sample itinerary that needs a flight a working Find', () => {
    const report: string[] = [];
    for (const itinerary of sampleItineraries) {
      const stops = itinerary.stops.map((stop, index) => sampleStop(stop.name, stop.country, index));
      const context = resolveTripContext({
        originLabel: 'Vancouver, British Columbia, Canada',
        originLat: 49.28,
        originLng: -123.12,
        stops,
      });
      const needsFlight = context.legs.some((leg) => leg.mode === 'fly');
      const bookings = deriveBookingItems({
        stops,
        days: [],
        adults: 2,
        kids: 0,
        origin: 'Vancouver, British Columbia, Canada',
        originLat: 49.28,
        originLng: -123.12,
      });
      const flights = bookings.filter((item) => item.kind === 'flights');
      const finds = flights.map((flight) => {
        const code = flight.destination && /^[A-Z]{3}$/.test(flight.destination) ? flight.destination : 'plain';
        return `${flight.link === 'flights' ? 'Find' : 'no Find'} ${code}`;
      });
      report.push(`${itinerary.slug}\t${needsFlight ? 'flight' : 'no flight'}\t${finds.join(', ') || 'none'}`);
      if (!needsFlight) continue;
      expect(flights.length).toBeGreaterThan(0);
      for (const flight of flights) {
        expect(flight.link).toBe('flights');
        if (flight.destination) expect(flight.destination).toMatch(/^[A-Z]{3}$/);
        if (flight.origin) expect(flight.origin).toMatch(/^[A-Z]{3}$/);
      }
    }
    console.log(report.join('\n'));
  });
});
