import { sampleItineraries } from '@/content/sample-itineraries';
import { liveSiteMode, resolveTripContext, suggestBetween } from '@/lib/trip-context';
import type { TripStop } from '@/types/trip';

const CITY: Record<string, { lat: number; lng: number; country: string }> = {
  Uluwatu: { lat: -8.829, lng: 115.085, country: 'Indonesia' },
  Ubud: { lat: -8.507, lng: 115.263, country: 'Indonesia' },
  'Nusa Lembongan': { lat: -8.68, lng: 115.45, country: 'Indonesia' },
  Canggu: { lat: -8.648, lng: 115.138, country: 'Indonesia' },
  'Tanjung Puting National Park': { lat: -2.766, lng: 111.9, country: 'Indonesia' },
  Tangkoko: { lat: 1.52, lng: 125.18, country: 'Indonesia' },
  Bunaken: { lat: 1.623, lng: 124.76, country: 'Indonesia' },
  Oaxaca: { lat: 17.0732, lng: -96.7266, country: 'Mexico' },
  'Puerto Escondido': { lat: 15.872, lng: -97.0767, country: 'Mexico' },
  Zipolite: { lat: 15.663, lng: -96.51, country: 'Mexico' },
  Bangkok: { lat: 13.7563, lng: 100.5018, country: 'Thailand' },
  'Chiang Mai': { lat: 18.7883, lng: 98.9853, country: 'Thailand' },
  Phuket: { lat: 7.8804, lng: 98.3923, country: 'Thailand' },
  Krabi: { lat: 8.0863, lng: 98.9063, country: 'Thailand' },
  'Koh Lanta': { lat: 7.624, lng: 99.078, country: 'Thailand' },
  'New York City': { lat: 40.7128, lng: -74.006, country: 'United States' },
  Budapest: { lat: 47.4979, lng: 19.0402, country: 'Hungary' },
  Bratislava: { lat: 48.1486, lng: 17.1077, country: 'Slovakia' },
  Vienna: { lat: 48.2082, lng: 16.3738, country: 'Austria' },
  Paris: { lat: 48.8566, lng: 2.3522, country: 'France' },
  Interlaken: { lat: 46.686, lng: 7.863, country: 'Switzerland' },
  Venice: { lat: 45.4408, lng: 12.3155, country: 'Italy' },
  Florence: { lat: 43.7696, lng: 11.2558, country: 'Italy' },
  Rome: { lat: 41.9028, lng: 12.4964, country: 'Italy' },
  Tofino: { lat: 49.153, lng: -125.907, country: 'Canada' },
  Lisbon: { lat: 38.7223, lng: -9.1393, country: 'Portugal' },
  Sintra: { lat: 38.803, lng: -9.378, country: 'Portugal' },
  Sorrento: { lat: 40.6263, lng: 14.3758, country: 'Italy' },
  Positano: { lat: 40.628, lng: 14.485, country: 'Italy' },
  Amalfi: { lat: 40.634, lng: 14.603, country: 'Italy' },
  Tokyo: { lat: 35.6762, lng: 139.6503, country: 'Japan' },
  Hakone: { lat: 35.232, lng: 139.107, country: 'Japan' },
  Kyoto: { lat: 35.0116, lng: 135.7681, country: 'Japan' },
  Osaka: { lat: 34.6937, lng: 135.5023, country: 'Japan' },
  Istanbul: { lat: 41.0082, lng: 28.9784, country: 'Turkey' },
  Göreme: { lat: 38.6431, lng: 34.8289, country: 'Turkey' },
  Antalya: { lat: 36.8969, lng: 30.7133, country: 'Turkey' },
  Pamukkale: { lat: 37.921, lng: 29.121, country: 'Turkey' },
  Selçuk: { lat: 37.95, lng: 27.368, country: 'Turkey' },
};

function stopFrom(name: string, index: number): TripStop {
  const city = CITY[name];
  return {
    id: `stop-${index}`,
    city: name,
    country: city.country,
    destination: `${name}, ${city.country}`,
    lat: city.lat,
    lng: city.lng,
    startDate: '2027-06-01',
    endDate: '2027-06-04',
  };
}

const MIXED: Array<[string, string, string, string, number, number, number, number]> = [
  ['Reykjavik', 'Iceland', 'Vik', 'Iceland', 64.1466, -21.9426, 63.4186, -19.006],
  ['New York', 'United States', 'Boston', 'United States', 40.7128, -74.006, 42.3601, -71.0589],
  ['Zadar', 'Croatia', 'Split', 'Croatia', 44.1194, 15.2314, 43.5081, 16.4402],
  ['Honolulu', 'United States', 'Maui', 'United States', 21.3069, -157.8583, 20.7984, -156.3319],
  ['Halifax', 'Canada', 'Charlottetown', 'Canada', 44.6488, -63.5752, 46.2382, -63.1311],
  ['Sorrento', 'Italy', 'Positano', 'Italy', 40.6263, 14.3758, 40.628, 14.485],
  ['Athens', 'Greece', 'Mykonos', 'Greece', 37.9838, 23.7275, 37.4467, 25.3289],
  ['Athens', 'Greece', 'Rhodes', 'Greece', 37.9838, 23.7275, 36.4341, 28.2176],
  ['London', 'United Kingdom', 'Paris', 'France', 51.5074, -0.1278, 48.8566, 2.3522],
  ['Dublin', 'Ireland', 'Belfast', 'United Kingdom', 53.3498, -6.2603, 54.5973, -5.9301],
  ['Stockholm', 'Sweden', 'Helsinki', 'Finland', 59.3293, 18.0686, 60.1699, 24.9384],
  ['Miami', 'United States', 'Havana', 'Cuba', 25.7617, -80.1918, 23.1136, -82.3666],
  ['Bangkok', 'Thailand', 'Siem Reap', 'Cambodia', 13.7563, 100.5018, 13.3633, 103.8564],
  ['Vancouver', 'Canada', 'Seattle', 'United States', 49.2827, -123.1207, 47.6062, -122.3321],
  ['Madrid', 'Spain', 'Berlin', 'Germany', 40.4168, -3.7038, 52.52, 13.405],
  ['Paris', 'France', 'Lyon', 'France', 48.8566, 2.3522, 45.764, 4.8357],
  ['Rome', 'Italy', 'Florence', 'Italy', 41.9028, 12.4964, 43.7696, 11.2558],
  ['Tokyo', 'Japan', 'Kyoto', 'Japan', 35.6762, 139.6503, 35.0116, 135.7681],
  ['Lisbon', 'Portugal', 'Porto', 'Portugal', 38.7223, -9.1393, 41.1579, -8.6291],
  ['Phuket', 'Thailand', 'Krabi', 'Thailand', 7.8804, 98.3923, 8.0863, 98.9063],
  ['Portree', 'United Kingdom', 'Inverness', 'United Kingdom', 57.4125, -6.1942, 57.4778, -4.2247],
  ['Valletta', 'Malta', 'Mdina', 'Malta', 35.8989, 14.5146, 35.8881, 14.4031],
  ['Tirana', 'Albania', 'Durres', 'Albania', 41.3275, 19.8187, 41.3231, 19.4414],
  ['Copenhagen', 'Denmark', 'Malmo', 'Sweden', 55.6761, 12.5683, 55.605, 13.0038],
  ['Helsinki', 'Finland', 'Tallinn', 'Estonia', 60.1699, 24.9384, 59.437, 24.7536],
  ['Barcelona', 'Spain', 'Palma', 'Spain', 41.3874, 2.1686, 39.5696, 2.6502],
  ['Cancun', 'Mexico', 'Cozumel', 'Mexico', 21.1619, -86.8515, 20.4229, -86.9223],
  ['Seattle', 'United States', 'Portland', 'United States', 47.6062, -122.3321, 45.5152, -122.6784],
  ['Oaxaca', 'Mexico', 'Puerto Escondido', 'Mexico', 17.0732, -96.7266, 15.872, -97.0767],
  ['Milan', 'Italy', 'Engelberg', 'Switzerland', 45.4642, 9.19, 46.821, 8.401],
];

function legsFor(origin: string, originLat: number, originLng: number, stops: TripStop[]) {
  return resolveTripContext({ originLabel: origin, originLat, originLng, stops }).legs;
}

function liveMode(
  fromLabel: string,
  toLabel: string,
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): string {
  const suggested = suggestBetween(fromLabel, toLabel, 'live');
  return liveSiteMode(suggested, { label: fromLabel, ...from }, { label: toLabel, ...to }).mode;
}

describe('leg change lists', () => {
  it('prints legs that change from the live site', () => {
    const sampleChanges: string[] = [];
    for (const itinerary of sampleItineraries) {
      const stops = itinerary.stops.map((stop, index) => stopFrom(stop.name, index));
      const origin = { lat: 49.2827, lng: -123.1207 };
      const legs = legsFor('Vancouver, British Columbia, Canada', origin.lat, origin.lng, stops);
      const points = [
        { label: 'Vancouver, British Columbia, Canada', ...origin },
        ...stops.map((stop) => ({ label: `${stop.city}, ${stop.country}`, lat: stop.lat as number, lng: stop.lng as number })),
        { label: 'Vancouver, British Columbia, Canada', ...origin },
      ];
      for (const leg of legs) {
        const from = points.find((point) => point.label === leg.fromLabel || leg.fromLabel.startsWith(point.label.split(',')[0]));
        const to = points.find((point) => point.label === leg.toLabel || leg.toLabel.startsWith(point.label.split(',')[0]));
        if (!from || !to) continue;
        const live = liveMode(leg.fromLabel, leg.toLabel, from, to);
        if (live !== leg.mode) {
          sampleChanges.push(`${itinerary.slug}\t${leg.fromLabel.split(',')[0]} → ${leg.toLabel.split(',')[0]}\t${live} → ${leg.mode}`);
        }
      }
    }
    const mixedChanges: string[] = [];
    for (const [fromCity, fromCountry, toCity, toCountry, fromLat, fromLng, toLat, toLng] of MIXED) {
      const fromLabel = `${fromCity}, ${fromCountry}`;
      const toLabel = `${toCity}, ${toCountry}`;
      const legs = legsFor(fromLabel, fromLat, fromLng, [
        {
          id: 'to',
          city: toCity,
          country: toCountry,
          destination: toLabel,
          lat: toLat,
          lng: toLng,
          startDate: '2027-06-01',
          endDate: '2027-06-04',
        },
      ]);
      const hop = legs.find((leg) => leg.fromLabel.startsWith(fromCity) && leg.toLabel.startsWith(toCity));
      const live = liveMode(fromLabel, toLabel, { lat: fromLat, lng: fromLng }, { lat: toLat, lng: toLng });
      if ((hop?.mode ?? 'none') !== live) {
        mixedChanges.push(`${fromCity} → ${toCity}\t${live} → ${hop?.mode ?? 'none'}`);
      }
    }
    // eslint-disable-next-line no-console
    console.log(['SAMPLE CHANGES', ...(sampleChanges.length ? sampleChanges : ['(none)']), 'MIXED CHANGES', ...(mixedChanges.length ? mixedChanges : ['(none)'])].join('\n'));
    expect(MIXED).toHaveLength(30);
  });
});
