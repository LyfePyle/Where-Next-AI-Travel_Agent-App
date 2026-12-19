import {
  dedupePlaceSuggestions,
  isSuggestablePhotonPlace,
  mergePlaceSuggestions,
  orderSuggestionsByBias,
  photonSearchUrl,
  placeSuggestionLabel,
  suggestionsFromPhoton,
  type PlaceSuggestion,
} from '@/lib/place-suggest';

function feature(
  name: string,
  state: string,
  country: string,
  lng: number,
  lat: number,
  osmKey: string,
  osmValue: string,
  type: string
) {
  return {
    geometry: { coordinates: [lng, lat] },
    properties: {
      name,
      state,
      country,
      type,
      osm_key: osmKey,
      osm_value: osmValue,
    },
  };
}

function item(
  partial: Partial<PlaceSuggestion> & Pick<PlaceSuggestion, 'city' | 'country'>
): PlaceSuggestion {
  const region = partial.region;
  return {
    label: placeSuggestionLabel(partial.city, region, partial.country),
    lat: partial.lat ?? 1,
    lng: partial.lng ?? 2,
    storable: partial.storable ?? true,
    ...partial,
    label: partial.label ?? placeSuggestionLabel(partial.city, region, partial.country),
  };
}

describe('mergePlaceSuggestions', () => {
  it('ignores queries shorter than 3 characters', () => {
    expect(
      mergePlaceSuggestions('va', [item({ city: 'Vancouver', country: 'Canada' })])
    ).toEqual([]);
  });

  it('keeps a small beach town', () => {
    const merged = mergePlaceSuggestions('Zipolite', [
      item({
        city: 'Zipolite',
        region: 'Oaxaca',
        country: 'Mexico',
        lat: 15.66,
        lng: -96.52,
      }),
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0].storable).toBe(true);
    expect(merged[0].label).toBe('Zipolite, Oaxaca, Mexico');
  });

  it('drops a second row for the same place', () => {
    const dominical = item({
      city: 'Liberia',
      region: 'Guanacaste',
      country: 'Costa Rica',
      lat: 10.63,
      lng: -85.44,
    });
    const county = { ...dominical, region: 'Guanacaste', lat: 10.64, lng: -85.45 };
    expect(dedupePlaceSuggestions([dominical, county])).toHaveLength(1);
  });
});

describe('orderSuggestionsByBias', () => {
  it('moves Costa Rica Dominical ahead of Panama when the bias is near Quepos', () => {
    const panama = item({
      city: 'Dominical',
      region: 'Chiriquí',
      country: 'Panama',
      lat: 8.53,
      lng: -82.72,
    });
    const costaRica = item({
      city: 'Dominical',
      region: 'Puntarenas',
      country: 'Costa Rica',
      lat: 9.25,
      lng: -83.86,
    });
    const ordered = orderSuggestionsByBias([panama, costaRica], { lat: 9.43, lng: -84.16 });
    expect(ordered[0].country).toBe('Costa Rica');
    expect(mergePlaceSuggestions('Dominical', [panama, costaRica], { lat: 9.43, lng: -84.16 })[0].country).toBe(
      'Costa Rica'
    );
  });
});

describe('suggestionsFromPhoton', () => {
  it('keeps a town and a national park and drops a house', () => {
    const hits = suggestionsFromPhoton([
      {
        geometry: { coordinates: [-96.52, 15.66] },
        properties: {
          name: 'Zipolite',
          state: 'Oaxaca',
          country: 'Mexico',
          type: 'district',
          osm_key: 'place',
          osm_value: 'hamlet',
        },
      },
      {
        geometry: { coordinates: [98.53, 8.94] },
        properties: {
          name: 'Khao Sok National Park',
          state: 'Surat Thani',
          country: 'Thailand',
          type: 'other',
          osm_key: 'boundary',
          osm_value: 'national_park',
        },
      },
      {
        geometry: { coordinates: [-3.7, 40.4] },
        properties: { name: 'Zipolite', state: 'Madrid', country: 'Spain', type: 'house' },
      },
    ]);
    expect(hits.map((h) => h.city)).toEqual(['Zipolite', 'Khao Sok National Park']);
    expect(hits[0].type).toBe('Hamlet');
    expect(hits[1].type).toBe('National park');
    expect(hits.every((h) => h.storable)).toBe(true);
  });

  it('keeps parks, reserves, and islands and drops zoos, gardens, and buildings', () => {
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
      {
        geometry: { coordinates: [125.2, 1.5] },
        properties: {
          name: 'Tangkoko Nature Reserve',
          country: 'Indonesia',
          osm_key: 'boundary',
          osm_value: 'nature_reserve',
        },
      },
      {
        geometry: { coordinates: [115.5, -8.7] },
        properties: {
          name: 'Nusa Penida',
          country: 'Indonesia',
          osm_key: 'place',
          osm_value: 'town',
        },
      },
      {
        geometry: { coordinates: [116.04, -8.35] },
        properties: {
          name: 'Gili Air',
          country: 'Indonesia',
          osm_key: 'place',
          osm_value: 'island',
        },
      },
      {
        geometry: { coordinates: [124.76, 1.62] },
        properties: {
          name: 'Bunaken National Park',
          country: 'Indonesia',
          osm_key: 'boundary',
          osm_value: 'national_park',
        },
      },
      {
        geometry: { coordinates: [119.5, -8.55] },
        properties: {
          name: 'Komodo Island',
          country: 'Indonesia',
          osm_key: 'place',
          osm_value: 'island',
        },
      },
      {
        geometry: { coordinates: [99.08, 7.5] },
        properties: {
          name: 'Ko Lanta Yai',
          country: 'Thailand',
          osm_key: 'place',
          osm_value: 'island',
        },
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
          name: 'Hungarian Parliament Building',
          country: 'Hungary',
          osm_key: 'building',
          osm_value: 'yes',
        },
      },
      {
        geometry: { coordinates: [19.04, 47.5] },
        properties: {
          name: 'Fisherman\'s Bastion',
          country: 'Hungary',
          osm_key: 'tourism',
          osm_value: 'attraction',
        },
      },
    ]);
    expect(hits.map((h) => h.city)).toEqual([
      'Tanjung Puting National Park',
      'Tangkoko Nature Reserve',
      'Nusa Penida',
      'Gili Air',
      'Bunaken National Park',
      'Komodo Island',
      'Ko Lanta Yai',
    ]);
  });

  it('keeps both Vancouvers and drops facilities that used the locality layer', () => {
    const features = [
      feature('Vancouver', 'British Columbia', 'Canada', -123.11, 49.26, 'place', 'city', 'city'),
      feature(
        'Vancouver Fire and Rescue Services Training Grounds',
        'British Columbia',
        'Canada',
        -123.08,
        49.27,
        'landuse',
        'industrial',
        'locality'
      ),
      feature(
        'Vancouver Transit Centre',
        'British Columbia',
        'Canada',
        -123.14,
        49.2,
        'landuse',
        'industrial',
        'locality'
      ),
      feature(
        'Vancouver Airport Fuel Facilities Corporation Fuel Receiving Facility',
        'British Columbia',
        'Canada',
        -123.05,
        49.14,
        'landuse',
        'industrial',
        'locality'
      ),
      feature(
        'Vancouver Landfill Gas Conditioning Facility',
        'British Columbia',
        'Canada',
        -123.02,
        49.1,
        'landuse',
        'industrial',
        'locality'
      ),
      feature('Vancouver', 'Washington', 'United States', -122.67, 45.63, 'place', 'city', 'city'),
    ];
    const merged = mergePlaceSuggestions('vancou', suggestionsFromPhoton(features), {
      lat: 49.28,
      lng: -123.12,
    });
    expect(merged.map((row) => row.label)).toEqual([
      'Vancouver, British Columbia, Canada',
      'Vancouver, Washington, United States',
    ]);
    const text = merged.map((row) => row.label).join(' ');
    expect(text).not.toMatch(/Facility|Training Grounds|Transit Centre|Landfill/i);
  });

  it('keeps Monteverde district, drops a province and a mall, and tags an area', () => {
    const hits = suggestionsFromPhoton([
      {
        geometry: { coordinates: [-84.82, 10.28] },
        properties: {
          name: 'Monteverde',
          state: 'Puntarenas Province',
          country: 'Costa Rica',
          osm_key: 'boundary',
          osm_value: 'administrative',
          extra: { admin_level: '8' },
        },
      },
      {
        geometry: { coordinates: [-84.0, 9.9] },
        properties: {
          name: 'Puntarenas',
          state: 'Puntarenas Province',
          country: 'Costa Rica',
          osm_key: 'boundary',
          osm_value: 'administrative',
          extra: { admin_level: '4' },
        },
      },
      feature('Vancouver Mall', 'Washington', 'United States', -122.59, 45.65, 'place', 'suburb', 'district'),
      feature('Vancouver Heights', 'Washington', 'United States', -122.6, 45.62, 'place', 'suburb', 'district'),
      {
        geometry: { coordinates: [-122.67, 45.63] },
        properties: {
          name: 'Vancouver',
          state: 'Washington',
          country: 'United States',
          osm_key: 'boundary',
          osm_value: 'administrative',
          extra: { admin_level: '8' },
        },
      },
    ]);
    expect(hits.map((row) => [row.city, row.type])).toEqual([
      ['Monteverde', 'District'],
      ['Vancouver Heights', 'Area'],
      ['Vancouver', 'District'],
    ]);
    const merged = mergePlaceSuggestions('monteverde', hits, { lat: 9.43, lng: -84.16 });
    expect(merged[0]).toMatchObject({
      city: 'Monteverde',
      country: 'Costa Rica',
      type: 'District',
    });
    expect(mergePlaceSuggestions('vancou', hits).map((row) => row.city)).toEqual(['Vancouver Heights']);
  });

  it('ranks a district behind a city or town', () => {
    const district = item({
      city: 'Monteverde',
      region: 'Puntarenas',
      country: 'Costa Rica',
      lat: 10.28,
      lng: -84.82,
      type: 'District',
    });
    const town = item({
      city: 'Monteverde',
      region: 'Puntarenas',
      country: 'Costa Rica',
      lat: 8.0,
      lng: -83.0,
      type: 'Town',
    });
    const ordered = orderSuggestionsByBias([district, town], { lat: 10.28, lng: -84.82 });
    expect(ordered.map((row) => row.type)).toEqual(['Town', 'District']);
  });

  it('rejects streets', () => {
    expect(isSuggestablePhotonPlace({ type: 'street', osm_key: 'highway', osm_value: 'residential' })).toBe(
      false
    );
  });
});

describe('photonSearchUrl', () => {
  it('asks Photon for place layers and does not send a location bias', () => {
    const url = new URL(photonSearchUrl('Dominical'));
    expect(url.searchParams.get('lang')).toBe('en');
    expect(url.searchParams.get('lat')).toBeNull();
    expect(url.searchParams.get('lon')).toBeNull();
    expect(url.searchParams.get('location_bias_scale')).toBeNull();
    expect(url.searchParams.getAll('layer')).toEqual(
      expect.arrayContaining(['city', 'locality', 'other'])
    );
    expect(url.searchParams.getAll('layer')).not.toContain('street');
    expect(url.searchParams.getAll('layer')).not.toContain('house');
    expect(url.searchParams.get('limit')).toBe('15');
  });
});

const vancouverBias = { lat: 49.28, lng: -123.12 };

describe('prominent places outrank same-name hamlets', () => {
  function ranked(query: string, rows: ReturnType<typeof feature>[]) {
    return mergePlaceSuggestions(query, suggestionsFromPhoton(rows), vancouverBias).map(
      (row) => row.label
    );
  }

  it('lists London, England first and London, Ontario in the top 3', () => {
    const labels = ranked('London', [
      feature('London', 'Oregon', 'United States', -122.98, 42.98, 'place', 'hamlet', 'locality'),
      feature('London', 'England', 'United Kingdom', -0.13, 51.51, 'place', 'city', 'city'),
      feature('London', 'Ontario', 'Canada', -81.25, 42.98, 'place', 'city', 'city'),
      feature('London', 'Kentucky', 'United States', -84.08, 37.13, 'place', 'city', 'city'),
    ]);
    expect(labels[0]).toBe('London, England, United Kingdom');
    expect(labels.slice(0, 3)).toContain('London, Ontario, Canada');
    expect(labels[0]).not.toMatch(/Oregon/);
  });

  it('lists Paris, France ahead of Paris, Texas', () => {
    const labels = ranked('Paris', [
      feature('Paris', 'Texas', 'United States', -95.55, 33.66, 'place', 'town', 'city'),
      feature('Paris', 'Île-de-France', 'France', 2.35, 48.86, 'place', 'city', 'city'),
      feature('Paris', 'Kentucky', 'United States', -84.25, 38.21, 'place', 'city', 'city'),
    ]);
    expect(labels[0]).toBe('Paris, Île-de-France, France');
  });

  it('lists Vancouver, BC ahead of the island and Vancouver, Washington', () => {
    const labels = ranked('Vancouver', [
      feature('Vancouver Island', 'British Columbia', 'Canada', -125.7, 49.6, 'place', 'island', 'locality'),
      feature('Vancouver', 'British Columbia', 'Canada', -123.12, 49.28, 'place', 'city', 'city'),
      feature('Vancouver', 'Washington', 'United States', -122.67, 45.63, 'place', 'city', 'city'),
      feature('Vancouver', 'Cundinamarca', 'Colombia', -74.6, 4.6, 'place', 'hamlet', 'locality'),
    ]);
    expect(labels[0]).toBe('Vancouver, British Columbia, Canada');
  });

  it('lists Sydney, Australia ahead of Sydney, Nova Scotia', () => {
    const labels = ranked('Sydney', [
      feature('Sydney', 'Florida', 'United States', -81.3, 27.7, 'place', 'hamlet', 'locality'),
      feature('Sydney', 'New South Wales', 'Australia', 151.21, -33.87, 'place', 'city', 'city'),
      feature('Sydney', 'Nova Scotia', 'Canada', -60.2, 46.1, 'place', 'city', 'city'),
    ]);
    expect(labels[0]).toBe('Sydney, New South Wales, Australia');
  });

  it('lists Oaxaca City ahead of the Sonora hamlet', () => {
    const labels = ranked('Oaxaca', [
      feature('Oaxaca', 'Sonora', 'Mexico', -110.3, 29.1, 'place', 'hamlet', 'locality'),
      feature('Oaxaca City', 'Oaxaca', 'Mexico', -96.72, 17.07, 'place', 'city', 'city'),
      feature('Oaxaca', 'Sonora', 'Mexico', -109.5, 27.5, 'place', 'village', 'locality'),
    ]);
    expect(labels[0]).toBe('Oaxaca City, Oaxaca, Mexico');
    expect(labels[0]).not.toMatch(/Sonora/);
    expect(labels.some((label) => label.includes('Sonora'))).toBe(false);
  });
});

describe('continents, regions, and countries', () => {
  function rows(query: string, photon: ReturnType<typeof feature>[] = []) {
    return mergePlaceSuggestions(query, suggestionsFromPhoton(photon));
  }

  it('lists Asia and its regions ahead of villages named Asia', () => {
    const suggestions = rows('asia', [
      feature('Asia', 'Lombardy', 'Italy', 10.1, 45.5, 'place', 'village', 'locality'),
      feature('Asia', 'Piura', 'Peru', -80.6, -4.6, 'place', 'hamlet', 'locality'),
    ]);
    expect(suggestions.slice(0, 5).map((row) => `${row.label} (${row.type})`)).toEqual([
      'Asia (Continent)',
      'Southeast Asia (Region)',
      'East Asia (Region)',
      'Central Asia (Region)',
      'South Asia (Region)',
    ]);
    expect(suggestions.some((row) => row.country === 'Italy' || row.country === 'Peru')).toBe(false);
    expect(suggestions[0].storable).toBe(false);
  });

  it('lists Japan as a country before any city', () => {
    const suggestions = rows('jap', [
      feature('Japaratinga', 'Alagoas', 'Brazil', -35.2, -9.1, 'place', 'town', 'city'),
    ]);
    expect(suggestions[0].label).toBe('Japan');
    expect(suggestions[0].type).toBe('Country');
  });

  it('lists Europe first', () => {
    const suggestions = rows('europe');
    expect(suggestions[0].label).toBe('Europe');
    expect(suggestions[0].type).toBe('Continent');
  });

  it('still lists London, England first', () => {
    const labels = rows('london', [
      feature('London', 'Oregon', 'United States', -122.98, 42.98, 'place', 'hamlet', 'locality'),
      feature('London', 'England', 'United Kingdom', -0.13, 51.51, 'place', 'city', 'city'),
      feature('London', 'Ontario', 'Canada', -81.25, 42.98, 'place', 'city', 'city'),
    ]).map((row) => row.label);
    expect(labels[0]).toBe('London, England, United Kingdom');
  });

  it('lists the Caribbean for carib', () => {
    const suggestions = rows('carib');
    expect(suggestions[0].label).toBe('the Caribbean');
    expect(suggestions[0].type).toBe('Region');
  });
});
