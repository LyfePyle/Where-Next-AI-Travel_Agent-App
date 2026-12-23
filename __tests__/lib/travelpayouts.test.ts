import { pickFlightableCode, type FlightableCity } from '@/lib/nearest-airport';
import {
  TRAVELPAYOUTS_BRANDS,
  airaloCountryUrl,
  airaloLink,
  aviasalesOpenJawParams,
  aviasalesParams,
  aviasalesTrackedLink,
  countryNameToIso,
  klookLink,
  klookSearchUrl,
  showTravelEsim,
  travelpayoutsUrl,
} from '@/lib/travelpayouts';

const CITIES: FlightableCity[] = [
  { code: 'YVR', name: 'Vancouver', country: 'CA', lat: 49.19, lon: -123.18 },
  { code: 'ZRH', name: 'Zurich', country: 'CH', lat: 47.46, lon: 8.55 },
  { code: 'BRN', name: 'Bern', country: 'CH', lat: 46.91, lon: 7.5 },
  { code: 'LON', name: 'London', country: 'GB', lat: 51.5, lon: -0.45 },
  { code: 'YXU', name: 'London', country: 'CA', lat: 43.03, lon: -81.15 },
];

describe('travelpayouts links', () => {
  const previous = {
    marker: process.env.NEXT_PUBLIC_TP_MARKER,
    trs: process.env.NEXT_PUBLIC_TP_TRS,
  };

  beforeEach(() => {
    process.env.NEXT_PUBLIC_TP_MARKER = '818206';
    process.env.NEXT_PUBLIC_TP_TRS = '613065';
  });

  afterAll(() => {
    process.env.NEXT_PUBLIC_TP_MARKER = previous.marker;
    process.env.NEXT_PUBLIC_TP_TRS = previous.trs;
  });

  it('uses the brand codes from the Travelpayouts full links', () => {
    expect(TRAVELPAYOUTS_BRANDS.airalo).toEqual({ campaignId: '541', p: '8310' });
    expect(TRAVELPAYOUTS_BRANDS.klook).toEqual({ campaignId: '137', p: '4110' });
    expect(TRAVELPAYOUTS_BRANDS.aviasales).toEqual({ campaignId: '100', p: '4114' });
  });

  it('builds one tp.media URL and reads marker and trs from env', () => {
    process.env.NEXT_PUBLIC_TP_MARKER = 'marker-test';
    process.env.NEXT_PUBLIC_TP_TRS = 'trs-test';
    const href = travelpayoutsUrl('klook', 'https://www.klook.com/search/result/?query=Lucerne');
    const url = new URL(href ?? '');
    expect(url.origin + url.pathname).toBe('https://tp.media/r');
    expect(url.searchParams.get('campaign_id')).toBe('137');
    expect(url.searchParams.get('marker')).toBe('marker-test');
    expect(url.searchParams.get('p')).toBe('4110');
    expect(url.searchParams.get('trs')).toBe('trs-test');
    expect(url.searchParams.get('u')).toBe('https://www.klook.com/search/result/?query=Lucerne');
  });

  it('hides the link when marker or trs is missing', () => {
    process.env.NEXT_PUBLIC_TP_MARKER = '';
    expect(klookLink('Lucerne')).toBeNull();
    expect(airaloLink('Switzerland')).toBeNull();
  });

  it('sends Klook to a city search and Airalo to the country page', () => {
    expect(klookSearchUrl('Lucerne, Switzerland')).toContain('query=Lucerne');
    expect(airaloCountryUrl('Switzerland')).toBe('https://www.airalo.com/switzerland-esim');
    const klook = klookLink('Lucerne, Switzerland');
    expect(new URL(klook?.url ?? '').searchParams.get('u')).toContain('query=Lucerne');
  });

  it('deep-links Aviasales to airport codes, never a country', async () => {
    const lookup = async (place: string) => (place.toLowerCase().startsWith('vancouver') ? 'YVR' : 'ZRH');
    const link = await aviasalesTrackedLink(
      {
        origin: 'Vancouver',
        destination: 'Lucerne, Switzerland',
        country: 'Switzerland',
        startDate: '2027-07-16',
        endDate: '2027-07-24',
        adults: 2,
      },
      lookup
    );
    expect(new URL(link?.url ?? '').searchParams.get('u')).toBe(
      'https://www.aviasales.com/search/YVR1607ZRH24072'
    );
    const hidden = await aviasalesTrackedLink(
      {
        origin: 'Vancouver',
        destination: 'Lucerne, Switzerland',
        startDate: '2027-07-16',
        endDate: '2027-07-24',
        adults: 2,
      },
      async (place) => (place.toLowerCase().startsWith('vancouver') ? 'YVR' : null)
    );
    expect(hidden).toBeNull();
    expect(aviasalesParams({
      originCode: 'YVR',
      destinationCode: 'CH',
      departDate: '2027-07-16',
      returnDate: '2027-07-24',
      adults: 2,
    })).toBeNull();
    expect(aviasalesParams({
      originCode: 'YVR',
      destinationCode: 'ZRH',
      departDate: '2027-07-16',
      returnDate: '2027-07-24',
      adults: 2,
    })).toEqual({ params: 'YVR1607ZRH24072', dated: true });
    expect(aviasalesParams({
      originCode: 'YVR',
      destinationCode: 'OSA',
      departDate: '2027-06-01',
      returnDate: '2027-06-08',
      adults: 2,
    })).toEqual({ params: 'YVR0106OSA08062', dated: true });
    expect(aviasalesParams({
      originCode: 'YVR',
      destinationCode: 'REK',
      departDate: '2027-06-01',
      returnDate: '2027-06-08',
      adults: 2,
    })).toEqual({ params: 'YVR0106REK08062', dated: true });
    expect(aviasalesParams({
      originCode: 'YVR',
      destinationCode: 'BUD',
      departDate: '2027-09-17',
      returnDate: '2027-09-17',
      adults: 2,
    })).toEqual({ params: 'YVR1709BUD2', dated: true });
    expect(aviasalesOpenJawParams({
      homeCode: 'YVR',
      arriveCode: 'BUD',
      leaveCode: 'VIE',
      departDate: '2027-09-17',
      returnDate: '2027-10-15',
      adults: 2,
    })).toEqual({ params: 'YVR1709BUD-VIE1510YVR2', dated: true });
  });

  it('maps Lucerne to Zurich and hides a place with no airport nearby', () => {
    const lucerne = { lat: 47.05, lon: 8.31 };
    expect(pickFlightableCode('Lucerne', 'CH', CITIES, lucerne).code).toBe('ZRH');
    expect(pickFlightableCode('Vancouver', null, CITIES, null)).toEqual({ code: 'YVR', needsCoords: false });
    expect(pickFlightableCode('London', 'CA', CITIES, null).code).toBe('YXU');
    expect(pickFlightableCode('London', 'GB', CITIES, null).code).toBe('LON');
    expect(pickFlightableCode('Nowhere', null, CITIES, { lat: 0, lon: 0 }).code).toBeNull();
    expect(countryNameToIso('Switzerland')).toBe('CH');
    expect(countryNameToIso('France')).toBe('FR');
    expect(countryNameToIso('United Kingdom')).toBe('GB');
    expect(countryNameToIso('UK')).toBe('GB');
    expect(countryNameToIso('USA')).toBe('US');
    expect(countryNameToIso('United States')).toBe('US');
    expect(countryNameToIso('Turkey')).toBe('TR');
  });

  it('skips an eSIM for a stay-local trip in the home country', () => {
    expect(showTravelEsim({
      stayLocal: false,
      originCountry: 'Canada',
      destinationCountry: 'Switzerland',
    })).toBe(true);
    expect(showTravelEsim({
      stayLocal: 'weekend',
      originCountry: 'Canada',
      destinationCountry: 'Canada',
    })).toBe(false);
    expect(showTravelEsim({
      stayLocal: 'weekend',
      originCountry: 'Canada',
      destinationCountry: 'United States',
    })).toBe(true);
  });
});
