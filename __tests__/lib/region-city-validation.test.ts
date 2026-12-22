import { nominatimLooksLikeRegion } from '@/lib/geocode-place';
import { isGeographicRegion } from '@/lib/region-places';
import { validateDestinationInput } from '@/lib/validate-place';

jest.mock('@/lib/geocode-place', () => {
  const actual = jest.requireActual('@/lib/geocode-place');
  return {
    ...actual,
    searchPlaceCandidates: jest.fn(),
  };
});

import { searchPlaceCandidates } from '@/lib/geocode-place';

const searchMock = searchPlaceCandidates as jest.MockedFunction<typeof searchPlaceCandidates>;

function jsonResponse(body: unknown) {
  return { ok: true, json: async () => body };
}

/** Real Nominatim shapes: cities are usually boundary/administrative. */
const CITY_ROWS: Record<string, object[]> = {
  berlin: [
    {
      name: 'Berlin',
      class: 'boundary',
      type: 'administrative',
      addresstype: 'city',
      lat: '52.517',
      lon: '13.389',
      address: { city: 'Berlin', country: 'Germany', country_code: 'de' },
    },
  ],
  rome: [
    {
      name: 'Rome',
      class: 'boundary',
      type: 'administrative',
      addresstype: 'city',
      lat: '41.893',
      lon: '12.483',
      address: { city: 'Rome', country: 'Italy', country_code: 'it' },
    },
    {
      name: 'City of Rome',
      class: 'boundary',
      type: 'administrative',
      addresstype: 'city',
      lat: '43.226',
      lon: '-75.491',
      address: { city: 'Rome', state: 'New York', country: 'United States', country_code: 'us' },
    },
  ],
  lisbon: [
    {
      name: 'Lisbon',
      class: 'boundary',
      type: 'administrative',
      addresstype: 'city',
      lat: '38.707',
      lon: '-9.136',
      address: { city: 'Lisbon', country: 'Portugal', country_code: 'pt' },
    },
    {
      name: 'Town of Lisbon',
      class: 'boundary',
      type: 'administrative',
      addresstype: 'town',
      lat: '44.72',
      lon: '-75.32',
      address: { town: 'Lisbon', state: 'New York', country: 'United States', country_code: 'us' },
    },
  ],
  kyoto: [
    {
      name: 'Kyoto',
      class: 'boundary',
      type: 'administrative',
      addresstype: 'city',
      lat: '35.011',
      lon: '135.768',
      address: { city: 'Kyoto', country: 'Japan', country_code: 'jp' },
    },
  ],
  tofino: [
    {
      name: 'Tofino',
      class: 'boundary',
      type: 'administrative',
      addresstype: 'town',
      lat: '49.153',
      lon: '-125.907',
      address: { town: 'Tofino', country: 'Canada', country_code: 'ca' },
    },
  ],
};

const REGION_ROWS: Record<string, object[]> = {
  dolomites: [
    {
      name: 'Dolomites',
      class: 'place',
      type: 'region',
      addresstype: 'region',
      lat: '46.4',
      lon: '11.8',
      address: { region: 'Dolomites', country: 'Italy', country_code: 'it' },
    },
  ],
  tuscany: [
    {
      name: 'Tuscany',
      class: 'boundary',
      type: 'administrative',
      addresstype: 'state',
      lat: '43.4',
      lon: '11.0',
      address: { state: 'Tuscany', country: 'Italy', country_code: 'it' },
    },
  ],
};

function mockNominatim(rowsByQuery: Record<string, object[]>) {
  (global.fetch as jest.Mock).mockImplementation(async (url: string) => {
    const href = String(url);
    if (!href.includes('nominatim')) throw new Error(`unexpected fetch ${href}`);
    const query = (new URL(href).searchParams.get('q') || '').toLowerCase();
    return jsonResponse(rowsByQuery[query] ?? []);
  });
}

describe('region check uses real Nominatim city rows', () => {
  beforeEach(() => {
    searchMock.mockReset();
    mockNominatim({ ...CITY_ROWS, ...REGION_ROWS });
  });

  afterEach(() => {
    (global.fetch as jest.Mock).mockReset();
  });

  it.each([
    ['Berlin', CITY_ROWS.berlin[0]],
    ['Rome', CITY_ROWS.rome[0]],
    ['Lisbon', CITY_ROWS.lisbon[0]],
    ['Kyoto', CITY_ROWS.kyoto[0]],
    ['Tofino', CITY_ROWS.tofino[0]],
  ])('does not treat %s as a region just because it is administrative', (_name, row) => {
    expect(isGeographicRegion(row as { class: string; type: string; addresstype: string })).toBe(
      false
    );
  });

  it('treats Tuscany and the Dolomites as regions', () => {
    expect(
      isGeographicRegion(REGION_ROWS.tuscany[0] as { class: string; type: string; addresstype: string })
    ).toBe(true);
    expect(
      isGeographicRegion(
        REGION_ROWS.dolomites[0] as { class: string; type: string; addresstype: string }
      )
    ).toBe(true);
  });

  it('does not call a city a region when Nominatim returns boundary/administrative', async () => {
    await expect(nominatimLooksLikeRegion('Berlin')).resolves.toBe(false);
    await expect(nominatimLooksLikeRegion('Rome')).resolves.toBe(false);
    await expect(nominatimLooksLikeRegion('Lisbon')).resolves.toBe(false);
    await expect(nominatimLooksLikeRegion('Kyoto')).resolves.toBe(false);
    await expect(nominatimLooksLikeRegion('Tofino')).resolves.toBe(false);
  });

  it('still recognizes a real region from Nominatim rows', async () => {
    await expect(nominatimLooksLikeRegion('Dolomites')).resolves.toBe(true);
    await expect(nominatimLooksLikeRegion('Tuscany')).resolves.toBe(true);
  });
});

describe('typed cities search before the region check', () => {
  beforeEach(() => {
    searchMock.mockReset();
    mockNominatim({ ...CITY_ROWS, ...REGION_ROWS });
  });

  afterEach(() => {
    (global.fetch as jest.Mock).mockReset();
  });

  it('accepts Berlin as a city with coordinates', async () => {
    searchMock.mockResolvedValue([
      {
        name: 'Berlin',
        country: 'Germany',
        countryCode: 'DE',
        lat: 52.517,
        lon: 13.389,
        score: 400,
        source: 'nominatim',
      },
    ]);
    const result = await validateDestinationInput('Berlin');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.validated.country).toBe('Germany');
    expect(result.validated.lat).toBeCloseTo(52.517);
    expect(searchMock).toHaveBeenCalled();
  });

  it('does not offer similar-name towns when a region has no listed towns', async () => {
    searchMock.mockResolvedValue([]);
    const result = await validateDestinationInput('Dolomites');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.region).toBe(true);
    expect(result.candidates ?? []).toEqual([]);
  });

  it('still offers listed towns for Tuscany', async () => {
    const result = await validateDestinationInput('Tuscany');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.region).toBe(true);
    expect(result.candidates?.some((town) => town.name === 'Florence')).toBe(true);
    expect(searchMock).not.toHaveBeenCalled();
  });
});
