import https from 'node:https';
import { sampleItineraries } from '@/content/sample-itineraries';
import { ensureFlightableCities } from '@/lib/flight-airports';
import { ownFlightableCity } from '@/lib/nearest-airport';
import { countryNameToIso } from '@/lib/travelpayouts';
import { resolveTripContext } from '@/lib/trip-context';
import type { TripStop } from '@/types/trip';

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

const CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  ...SAMPLE_COORDS,
  Uluwatu: { lat: -8.829, lng: 115.085 },
  Ubud: { lat: -8.507, lng: 115.263 },
  'Nusa Lembongan': { lat: -8.68, lng: 115.45 },
  Canggu: { lat: -8.648, lng: 115.138 },
  Tangkoko: { lat: 1.52, lng: 125.18 },
  Bunaken: { lat: 1.623, lng: 124.76 },
  Oaxaca: { lat: 17.0732, lng: -96.7266 },
  'Puerto Escondido': { lat: 15.872, lng: -97.0767 },
  Bangkok: { lat: 13.7563, lng: 100.5018 },
  'Chiang Mai': { lat: 18.7883, lng: 98.9853 },
  Phuket: { lat: 7.8804, lng: 98.3923 },
  Krabi: { lat: 8.0863, lng: 98.9063 },
  'New York City': { lat: 40.7128, lng: -74.006 },
  Budapest: { lat: 47.4979, lng: 19.0402 },
  Bratislava: { lat: 48.1486, lng: 17.1077 },
  Vienna: { lat: 48.2082, lng: 16.3738 },
  Paris: { lat: 48.8566, lng: 2.3522 },
  Venice: { lat: 45.4408, lng: 12.3155 },
  Florence: { lat: 43.7696, lng: 11.2558 },
  Rome: { lat: 41.9028, lng: 12.4964 },
  Tofino: { lat: 49.153, lng: -125.907 },
  Lisbon: { lat: 38.7223, lng: -9.1393 },
  Tokyo: { lat: 35.6762, lng: 139.6503 },
  Osaka: { lat: 34.6937, lng: 135.5023 },
  Istanbul: { lat: 41.0082, lng: 28.9784 },
  Antalya: { lat: 36.8969, lng: 30.7133 },
  Selçuk: { lat: 37.95, lng: 27.368 },
};

function sampleStop(name: string, country: string, index: number): TripStop {
  const city = CITY_COORDS[name];
  const listed = ownFlightableCity(name, countryNameToIso(country));
  return {
    id: `stop-${index}`,
    destination: `${name}, ${country}`,
    city: name,
    country,
    lat: city?.lat ?? listed?.lat,
    lng: city?.lng ?? listed?.lon,
    startDate: '2027-06-01',
    endDate: '2027-06-04',
  };
}

describe('sample itinerary legs', () => {
  beforeAll(async () => {
    global.fetch = realFetch as unknown as typeof fetch;
    const cities = await ensureFlightableCities();
    expect(cities.length).toBeGreaterThan(200);
  }, 30000);

  it('prints every sample leg with saved coordinates', () => {
    const lines: string[] = [];
    for (const itinerary of sampleItineraries) {
      const stops = itinerary.stops.map((stop, index) => sampleStop(stop.name, stop.country, index));
      const missing = stops.filter((stop) => stop.lat == null || stop.lng == null).map((stop) => stop.city);
      const context = resolveTripContext({
        originLabel: 'Vancouver, British Columbia, Canada',
        originLat: 49.2827,
        originLng: -123.1207,
        stops,
      });
      lines.push(`# ${itinerary.slug}${missing.length ? ` missing ${missing.join(', ')}` : ''}`);
      for (const leg of context.legs) {
        lines.push(`${leg.fromLabel.split(',')[0]} → ${leg.toLabel.split(',')[0]}\t${leg.mode}\t${leg.note}`);
      }
    }
    // eslint-disable-next-line no-console
    console.log(lines.join('\n'));
    expect(sampleItineraries).toHaveLength(11);
  });
});
