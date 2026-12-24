import { buildMultiStopSelectionPreview } from '@/lib/suggestion-drilldown';
import { planCostBreakdown } from '@/lib/budget-fit';
import { tripPlanCosts } from '@/lib/hotel-budget-note';
import { groupStopsByCountry } from '@/lib/trip-stops';
import type { TripSuggestion } from '@/hooks/useStreamingSuggestions';
import type { TripStop } from '@/types/trip';

function city(id: string, name: string, order: number): TripStop {
  return {
    id,
    city: name,
    country: 'Switzerland',
    destination: `${name}, Switzerland`,
    startDate: '',
    endDate: '',
    order,
  };
}

const primary: TripSuggestion = {
  id: 'ai-1',
  destination: 'Swiss Alps',
  country: 'Switzerland',
  city: 'Lucerne',
  fitScore: 90,
  description: 'Alps',
  weather: { condition: 'Clear', icon: '☀️' },
  crowdLevel: 'Medium',
  seasonality: 'Summer',
  estimatedTotal: 13650,
  hotelBand: { min: 120, max: 180, style: 'Mid-range', area: 'central hotel' },
  highlights: [],
  whyItFits: 'Mountains',
  stops: ['Lucerne', 'Interlaken', 'Mürren'],
  currency: 'USD',
};

describe('multi-stop selection preview cost', () => {
  const stops = [city('lucerne', 'Lucerne', 0), city('interlaken', 'Interlaken', 1), city('murren', 'Mürren', 2)];
  const groups = groupStopsByCountry(stops);
  const selected = new Set(stops.map((stop) => stop.id));

  it('prices the picked cities with the same formula as the Budget tab', () => {
    const preview = buildMultiStopSelectionPreview(
      groups,
      selected,
      primary,
      '2027-06-10',
      '2027-06-21',
      stops.map((stop) => stop.id),
      { travelers: 2, origin: 'Vancouver' }
    );
    expect(preview).not.toBeNull();
    const expected = planCostBreakdown({
      stops: preview!.stops,
      travelers: 2,
      origin: 'Vancouver',
    });
    const saved = tripPlanCosts({
      stops: preview!.stops,
      suggestions: {
        hotelBand: { min: 120, max: 180 },
        flightBand: { min: expected.flights, max: expected.flights },
        flightBandScope: 'party',
      },
      travelers: 2,
      origin: 'Vancouver',
    });
    expect(preview!.estimatedTotal).toBe(expected.total);
    expect(preview!.estimatedTotal).not.toBe(13650);
    expect(preview!.breakdown).toEqual(expected);
    expect(saved.breakdown.total).toBe(preview!.estimatedTotal);
    expect(preview!.currency).toBe('USD');
  });

  it('recalculates when the city order or nights change', () => {
    const first = buildMultiStopSelectionPreview(
      groups,
      selected,
      primary,
      '2027-06-10',
      '2027-06-21',
      ['lucerne', 'interlaken', 'murren'],
      { travelers: 2, origin: 'Vancouver' }
    );
    const reordered = buildMultiStopSelectionPreview(
      groups,
      selected,
      primary,
      '2027-06-10',
      '2027-06-21',
      ['murren', 'interlaken', 'lucerne'],
      { travelers: 2, origin: 'Vancouver' }
    );
    const longer = buildMultiStopSelectionPreview(
      groups,
      selected,
      primary,
      '2027-06-10',
      '2027-06-24',
      ['lucerne', 'interlaken', 'murren'],
      { travelers: 2, origin: 'Vancouver' }
    );
    expect(first).not.toBeNull();
    expect(reordered).not.toBeNull();
    expect(longer).not.toBeNull();
    expect(reordered!.routeTitle).toBe('Mürren → Interlaken → Lucerne');
    expect(longer!.estimatedTotal).toBeGreaterThan(first!.estimatedTotal);
    expect(longer!.nightSplit.reduce((sum, row) => sum + row.nights, 0)).toBe(14);
    expect(first!.nightSplit.reduce((sum, row) => sum + row.nights, 0)).toBe(11);
  });
});
