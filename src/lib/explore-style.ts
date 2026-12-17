import { placeThingKey } from '@/lib/place-things';
import type { ExploreStyle } from '@/lib/trip-preview';

export type { ExploreStyle };

export function explorePlaceKey(city: string, country: string): string {
  return placeThingKey(city, country);
}

export function parseExploreStyle(value: unknown): ExploreStyle | null {
  if (value === 'city_walk' || value === 'town_stroll' || value === 'day_outing' || value === 'none') {
    return value;
  }
  return null;
}

export function exploreButtonLabel(style: ExploreStyle | 'unknown', city: string): string {
  if (style === 'city_walk') return 'Walking tour';
  if (style === 'town_stroll') return 'Town stroll';
  if (style === 'day_outing') return 'Day outing';
  if (style === 'unknown') return `Explore ${city}`;
  return '';
}

export function exploreExpectation(style: ExploreStyle | 'unknown'): string {
  if (style === 'city_walk') return 'A 5–8 stop walk through the centre.';
  if (style === 'town_stroll') return 'Smaller places get shorter routes.';
  if (style === 'day_outing') return 'Island stops get a day outing instead of a walk.';
  if (style === 'unknown') return 'A walking route, town stroll or day outing, depending on the place.';
  return '';
}

export function exploreStopRange(style: ExploreStyle): { min: number; max: number; shape: string } {
  if (style === 'town_stroll') {
    return { min: 2, max: 4, shape: 'a short town stroll of 2 to 4 stops' };
  }
  if (style === 'day_outing') {
    return {
      min: 4,
      max: 6,
      shape: 'a day outing of 4 to 6 spots: a boat or snorkel, a viewpoint, and time on the water or the shore. Not a street-by-street walk.',
    };
  }
  if (style === 'none') {
    return { min: 0, max: 0, shape: 'no route' };
  }
  return { min: 5, max: 8, shape: 'a walking tour of 5 to 8 stops' };
}
