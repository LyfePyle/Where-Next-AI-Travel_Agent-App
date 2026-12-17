import { preferProminentPlace, type RankedPlace } from '@/lib/geocode-place';
import { resolveGeocodeCountry } from '@/lib/geocode-disambiguation';

function place(partial: Partial<RankedPlace> & Pick<RankedPlace, 'name' | 'importance' | 'settlement'>): RankedPlace {
  return {
    country: 'Somewhere',
    lat: 0,
    lon: 0,
    source: 'nominatim',
    ...partial,
  };
}

describe('prominent city over a sibling-country namesake', () => {
  it('keeps Vienna, Austria ahead of a Budapest building', () => {
    expect(resolveGeocodeCountry('Vienna', undefined, ['Hungary'])).toBeUndefined();
    const picked = preferProminentPlace(
      place({
        name: 'Vienna Konservatorium',
        country: 'Hungary',
        lat: 47.5,
        lon: 19.05,
        importance: 0.18,
        settlement: false,
      }),
      place({
        name: 'Vienna',
        country: 'Austria',
        lat: 48.208,
        lon: 16.373,
        importance: 0.74,
        settlement: true,
      })
    );
    expect(picked?.name).toBe('Vienna');
    expect(picked?.country).toBe('Austria');
  });

  it('keeps a real town when the requested country is itself a settlement', () => {
    const picked = preferProminentPlace(
      place({
        name: 'Paris',
        country: 'United States',
        importance: 0.42,
        settlement: true,
      }),
      place({
        name: 'Paris',
        country: 'France',
        importance: 0.86,
        settlement: true,
      })
    );
    expect(picked?.country).toBe('United States');
  });
});
