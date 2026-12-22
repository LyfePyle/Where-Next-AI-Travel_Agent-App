import { applyConfirmedPlace } from '@/lib/place-confirmation';
import {
  chooseDisplayCity,
  cleanCityName,
  cleanPlaceLabel,
  geocodeQueryForCity,
  stripIslandAffixes,
} from '@/lib/place-display-name';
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
    expect(cleanPlaceLabel('Island of Maui, Hawaii, United States')).toBe('Maui, Hawaii, United States');
    expect(cleanPlaceLabel('Phuket Island, Thailand')).toBe('Phuket, Thailand');
    expect(cleanPlaceLabel('Koh Samui Island, Thailand')).toBe('Koh Samui, Thailand');
    expect(cleanPlaceLabel('Sicily Island, Italy')).toBe('Sicily, Italy');
    expect(cleanPlaceLabel('Lombok Island, Indonesia')).toBe('Lombok, Indonesia');
  });

  it('keeps island names that are not the same place as the short name', () => {
    expect(cleanPlaceLabel('Vancouver Island, British Columbia, Canada')).toBe(
      'Vancouver Island, British Columbia, Canada'
    );
    expect(cleanPlaceLabel('Vancouver Island, BC')).toBe('Vancouver Island, BC');
    expect(cleanPlaceLabel('Prince Edward Island')).toBe('Prince Edward Island');
    expect(cleanPlaceLabel('Easter Island, Chile')).toBe('Easter Island, Chile');
    expect(cleanPlaceLabel('Cook Islands')).toBe('Cook Islands');
    expect(cleanPlaceLabel('Canary Islands')).toBe('Canary Islands');
    expect(cleanPlaceLabel('Faroe Islands')).toBe('Faroe Islands');
    expect(cleanPlaceLabel('Salt Spring Island')).toBe('Salt Spring Island');
    expect(cleanPlaceLabel('Isla Mujeres')).toBe('Isla Mujeres');
    expect(cleanPlaceLabel('Rhode Island, USA')).toBe('Rhode Island, USA');
    expect(stripIslandAffixes('Vancouver Island')).toBe('Vancouver Island');
    expect(cleanCityName('Isla Mujeres')).toBe('Isla Mujeres');
    expect(geocodeQueryForCity('Vancouver Island')).toBe('Vancouver Island');
    expect(geocodeQueryForCity('Bali Island')).toBe('Bali');
  });

  it('shows Bali when the geocoder returns Bali Island', () => {
    expect(chooseDisplayCity('Bali Island', 'Bali Island')).toBe('Bali');
    expect(chooseDisplayCity('Bali', 'Bali Island')).toBe('Bali');
    expect(chooseDisplayCity('Vancouver Island', 'Vancouver Island')).toBe('Vancouver Island');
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
