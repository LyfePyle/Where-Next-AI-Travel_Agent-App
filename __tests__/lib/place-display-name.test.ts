import { applyConfirmedPlace } from '@/lib/place-confirmation';
import { cleanCityName, cleanPlaceLabel, geocodeQueryForCity } from '@/lib/place-display-name';
import type { TripStop } from '@/types/trip';

function stop(city: string): TripStop {
  return {
    id: 's',
    city,
    country: 'Thailand',
    destination: `${city}, Thailand`,
    startDate: '',
    endDate: '',
    order: 0,
  };
}

describe('clean place names', () => {
  it('drops a municipality suffix, a vibe title, and the small Lanta island', () => {
    expect(cleanCityName('Chiang Mai City Municipality')).toBe('Chiang Mai');
    expect(cleanCityName('Coastal Escape Koh Yao Noi')).toBe('Koh Yao Noi');
    expect(cleanCityName('Ko Lanta Noi')).toBe('Koh Lanta');
    expect(geocodeQueryForCity('Koh Lanta')).toBe('Ko Lanta Yai');
  });

  it('shows Bali Island and Pulau Bali as Bali', () => {
    expect(cleanPlaceLabel('Bali Island, Indonesia')).toBe('Bali, Indonesia');
    expect(cleanPlaceLabel('Pulau Bali, Indonesia')).toBe('Bali, Indonesia');
    expect(cleanPlaceLabel('Rhode Island, USA')).toBe('Rhode Island, USA');
  });


  it('keeps the card name when the geocoder returns an official label', () => {
    const next = applyConfirmedPlace(stop('Chiang Mai'), {
      place: 'Chiang Mai City Municipality',
      name: 'Chiang Mai City Municipality',
      country: 'Thailand',
      lat: 18.79,
      lng: 98.98,
    });
    expect(next.city).toBe('Chiang Mai');
    expect(next.destination).toBe('Chiang Mai, Thailand');
    expect(next.lat).toBeCloseTo(18.79, 2);
  });
});
