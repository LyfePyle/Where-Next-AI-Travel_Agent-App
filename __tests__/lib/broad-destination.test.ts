import {
  distinctStopMixes,
  fillRoutesForPlace,
  isBroadDestination,
  needsTownMixes,
  routeFitsRegion,
} from '@/lib/broad-destination';
import { dedupeNearDuplicateSuggestions } from '@/lib/suggestion-dedupe';
import { splitNightsAcrossStops, stopCountRange, trimStopsForNights } from '@/lib/trip-stop-scale';
import { stayTownsOnIsland } from '@/lib/island-places';
import { cleanCityName, stripIslandAffixes } from '@/lib/place-display-name';
import { lookupIslandPlace } from '@/lib/island-places';
import { suggestionPlaceKey } from '@/lib/suggestion-place-key';
import { generateCacheKey } from '@/lib/cache';

describe('broad destinations', () => {
  it('treats islands, regions, and countries as broad', () => {
    expect(isBroadDestination('Bali, Indonesia')).toBe(true);
    expect(isBroadDestination('Thailand')).toBe(true);
    expect(isBroadDestination('Tuscany')).toBe(true);
    expect(isBroadDestination('Swiss Alps')).toBe(true);
    expect(isBroadDestination('Amalfi Coast')).toBe(true);
  });

  it('keeps a city as a single place', () => {
    expect(isBroadDestination('Paris, France')).toBe(false);
    expect(isBroadDestination('Paris')).toBe(false);
    expect(needsTownMixes('Bali, Indonesia')).toBe(true);
    expect(needsTownMixes('Tuscany')).toBe(true);
    expect(needsTownMixes('Indonesia')).toBe(false);
    expect(needsTownMixes('Paris, France')).toBe(false);
  });

  it('treats Island labels and picker Place, Region, Country as the island', () => {
    const labels = [
      'Bali Island, Indonesia',
      'Bali Island, Bali, Indonesia',
      'Island of Bali',
      'Phuket Island, Thailand',
      'Island of Maui, Hawaii, United States',
      'Koh Samui Island, Thailand',
      'Sicily Island, Italy',
      'Sicily, Italy',
    ];
    for (const label of labels) {
      expect(needsTownMixes(label)).toBe(true);
    }
    expect(needsTownMixes('Phuket, Thailand')).toBe(true);
    expect(needsTownMixes('Maui, Hawaii, United States')).toBe(true);
    expect(needsTownMixes('Koh Samui, Thailand')).toBe(true);
    expect(needsTownMixes('Rhode Island, United States')).toBe(false);
    expect(needsTownMixes('Paris, Ile-de-France, France')).toBe(false);
  });
});

describe('english place labels', () => {
  it('drops the Pulau prefix', () => {
    expect(cleanCityName('Pulau Bali')).toBe('Bali');
  });

  it('shortens Island words only when the short name is the same place', () => {
    expect(stripIslandAffixes('Bali Island')).toBe('Bali');
    expect(stripIslandAffixes('Island of Maui')).toBe('Maui');
    expect(stripIslandAffixes('Hawaiian Islands')).toBe('Hawaiian Islands');
    expect(stripIslandAffixes('Vancouver Island')).toBe('Vancouver Island');
    expect(lookupIslandPlace('Bali Island, Indonesia')?.city).toBe('Bali');
    expect(needsTownMixes('Vancouver Island, British Columbia, Canada')).toBe(false);
  });
});

describe('region fill routes', () => {
  it('lists Bali towns without the island itself', () => {
    expect(stayTownsOnIsland('bali')).toEqual(
      expect.arrayContaining(['Ubud', 'Uluwatu', 'Canggu', 'Sanur'])
    );
    expect(stayTownsOnIsland('bali')).not.toContain('Bali');
  });

  it('fills at least 3 distinct mixes for islands and regions', () => {
    for (const place of ['Bali, Indonesia', 'Tuscany', 'Swiss Alps', 'Amalfi Coast']) {
      const routes = fillRoutesForPlace(place);
      expect(routes.length).toBeGreaterThanOrEqual(3);
      expect(distinctStopMixes(routes)).toBeGreaterThanOrEqual(3);
    }
  });

  it('fills Bali Island from the same towns as Bali', () => {
    const routes = fillRoutesForPlace('Bali Island, Indonesia', 20);
    expect(routes.length).toBeGreaterThanOrEqual(3);
    expect(fillRoutesForPlace('Phuket Island, Thailand', 7).length).toBeGreaterThanOrEqual(3);
    expect(fillRoutesForPlace('Maui, Hawaii, United States', 7).length).toBeGreaterThanOrEqual(3);
    expect(fillRoutesForPlace('Koh Samui Island, Thailand', 7).length).toBeGreaterThanOrEqual(3);
    expect(fillRoutesForPlace('Sicily, Italy', 7).length).toBeGreaterThanOrEqual(3);
  });

  it('uses 3-4 stops for a 20-night Bali fill', () => {
    const routes = fillRoutesForPlace('Bali, Indonesia', 20);
    expect(routes.length).toBeGreaterThanOrEqual(3);
    for (const route of routes) {
      expect(route.stops.length).toBeGreaterThanOrEqual(3);
      expect(route.stops.length).toBeLessThanOrEqual(4);
    }
  });
});

describe('trip length and region bounds', () => {
  it('scales stop counts with nights', () => {
    expect(stopCountRange(7)).toEqual({ min: 2, max: 2, target: 2 });
    expect(stopCountRange(10)).toEqual({ min: 3, max: 3, target: 3 });
    expect(stopCountRange(20)).toEqual({ min: 3, max: 4, target: 4 });
    expect(stopCountRange(24)).toEqual({ min: 4, max: 5, target: 4 });
    expect(splitNightsAcrossStops(20, 4)).toEqual([5, 5, 5, 5]);
    expect(splitNightsAcrossStops(20, ['Seminyak', 'Ubud', 'Amed'], 'Ubud')).toEqual([6, 8, 6]);
    expect(splitNightsAcrossStops(5, ['Ubud', 'Canggu'], 'Ubud')).toEqual([2, 3]);
    expect(splitNightsAcrossStops(20, ['Canggu', 'Ubud', 'Sanur', 'Nusa Lembongan'], 'Canggu')).toEqual([4, 6, 4, 6]);
    const baliFour = splitNightsAcrossStops(20, ['Ubud', 'Seminyak', 'Amed', 'Nusa Dua'], 'Ubud');
    expect(baliFour.reduce((sum, n) => sum + n, 0)).toBe(20);
    expect(baliFour[0]).toBeGreaterThan(baliFour[1]);
    expect(new Set(baliFour).size).toBeGreaterThan(1);
    expect(stopCountRange(5)).toEqual({ min: 2, max: 2, target: 2 });
    expect(stopCountRange(3)).toEqual({ min: 1, max: 1, target: 1 });
    expect(trimStopsForNights(['Ubud', 'Canggu', 'Amed', 'Sanur'], 5, 'Ubud')).toEqual(['Ubud', 'Canggu']);
  });

  it('accepts Bali dive towns that are missing from the short list backup', () => {
    expect(routeFitsRegion('Bali, Indonesia', ['Ubud', 'Tulamben', 'Pemuteran'], 'Indonesia')).toBe(true);
    expect(routeFitsRegion('Bali, Indonesia', ['Padangbai', 'Candidasa', 'Sidemen'], 'Indonesia')).toBe(true);
    expect(routeFitsRegion('Bali, Indonesia', ['Ubud', 'Munduk', 'Amed'], 'Indonesia')).toBe(true);
    expect(routeFitsRegion('Bali, Indonesia', ['Ubud', 'Senggigi', 'Amed'], 'Indonesia')).toBe(false);
  });

  it('keeps Swiss Alps routes out of France', () => {
    expect(routeFitsRegion('Swiss Alps', ['Interlaken', 'Zermatt'], 'Switzerland')).toBe(true);
    expect(routeFitsRegion('Swiss Alps', ['Geneva', 'Chamonix'], 'Switzerland', 'Geneva and Chamonix')).toBe(false);
    expect(
      routeFitsRegion('Swiss Alps', ['Zermatt', 'Chamonix'], 'Switzerland', 'Swiss & French Alps')
    ).toBe(true);
  });
});

describe('single-city titles', () => {
  it('drops renamed copies of the same Paris trip', () => {
    const kept = dedupeNearDuplicateSuggestions(
      [
        { destination: 'Cultural Paris Escape', city: 'Paris' },
        { destination: 'Parisian Cultural Journey', city: 'Paris' },
        { destination: 'Paris and Versailles', city: 'Paris' },
        { destination: 'Montmartre base', city: 'Paris' },
      ],
      'Paris'
    );
    expect(kept.map((item) => item.destination)).toEqual([
      'Cultural Paris Escape',
      'Paris and Versailles',
      'Montmartre base',
    ]);
  });
});

describe('suggestion cards', () => {
  it('keeps two Bali routes that share a country', () => {
    const base = {
      country: 'Indonesia',
      city: 'Ubud',
    };
    const first = suggestionPlaceKey({
      ...base,
      destination: 'Ubud and Uluwatu',
      stops: ['Ubud', 'Uluwatu'],
    });
    const second = suggestionPlaceKey({
      ...base,
      destination: 'Canggu and Nusa Lembongan',
      city: 'Canggu',
      stops: ['Canggu', 'Nusa Lembongan'],
    });
    expect(first).not.toBe(second);
  });
});

describe('suggestion cache key', () => {
  it('uses v14 so old suggestion rows from the previous planner rules are skipped', () => {
    const key = generateCacheKey.suggestions({
      from: 'Vancouver',
      budget: 5500,
      vibes: ['beach'],
      adults: 2,
      kids: 0,
      destination: 'Bali Island, Indonesia',
    });
    expect(key.startsWith('suggestions_v14_')).toBe(true);
  });
});
