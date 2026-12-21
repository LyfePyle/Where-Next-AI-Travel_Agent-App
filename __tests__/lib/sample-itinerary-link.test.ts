import { itineraryBySlug } from '@/content/sample-itineraries';
import { planTripHrefForItinerary } from '@/lib/sample-itinerary-link';

describe('planTripHrefForItinerary', () => {
  const now = new Date('2027-01-01T12:00:00.000Z');

  it('fills Oaxaca, Puerto Escondido and Zipolite with their nights', () => {
    const trip = itineraryBySlug('oaxaca-puerto-escondido-zipolite-2-weeks');
    const href = planTripHrefForItinerary(trip!, now);
    const params = new URLSearchParams(href.split('?')[1]);
    const stops = JSON.parse(params.get('stops') || '[]') as { destination: string; startDate: string; endDate: string }[];
    expect(params.get('tripType')).toBe('multi');
    expect(stops.map((stop) => stop.destination)).toEqual(['Oaxaca', 'Puerto Escondido', 'Zipolite']);
    expect(stops.map((stop) => stop.endDate)).toEqual(['2027-02-03', '2027-02-07', '2027-02-11']);
  });

  it('includes Phuket on the Thailand route', () => {
    const trip = itineraryBySlug('thailand-bangkok-chiang-mai-phuket-krabi-koh-lanta-2-weeks');
    const href = planTripHrefForItinerary(trip!, now);
    const params = new URLSearchParams(href.split('?')[1]);
    const stops = JSON.parse(params.get('stops') || '[]') as { destination: string }[];
    expect(stops.map((stop) => stop.destination)).toEqual([
      'Bangkok',
      'Chiang Mai',
      'Phuket',
      'Krabi',
      'Koh Lanta',
    ]);
  });

  it('opens New York as one city for four nights', () => {
    const trip = itineraryBySlug('new-york-city-4-days');
    const params = new URLSearchParams(planTripHrefForItinerary(trip!, now).split('?')[1]);
    expect(params.get('tripType')).toBe('single');
    expect(params.get('destination')).toBe('New York City');
    expect(params.get('tripDuration')).toBe('4');
  });

  it('opens Tofino as one city for two nights', () => {
    const trip = itineraryBySlug('tofino-weekend-3-days');
    const params = new URLSearchParams(planTripHrefForItinerary(trip!, now).split('?')[1]);
    expect(params.get('tripType')).toBe('single');
    expect(params.get('destination')).toBe('Tofino');
    expect(params.get('tripDuration')).toBe('2');
  });

  it('fills the Turkey route and flies home from Izmir', () => {
    const trip = itineraryBySlug('turkey-istanbul-cappadocia-antalya-ephesus-2-weeks');
    const href = planTripHrefForItinerary(trip!, now);
    const params = new URLSearchParams(href.split('?')[1]);
    const stops = JSON.parse(params.get('stops') || '[]') as { destination: string; startDate: string; endDate: string }[];
    expect(stops.map((stop) => stop.destination)).toEqual([
      'Istanbul',
      'Göreme',
      'Antalya',
      'Pamukkale',
      'Selçuk',
    ]);
    expect(params.get('tripDuration')).toBe('14');
    expect(params.get('additionalDetails')).toBe('Fly home from Izmir.');
  });

  it('does not send the Japan route home from Kansai', () => {
    const trip = itineraryBySlug('japan-tokyo-hakone-kyoto-osaka-2-weeks');
    const params = new URLSearchParams(planTripHrefForItinerary(trip!, now).split('?')[1]);
    expect(params.get('additionalDetails')).toBeNull();
  });
});
