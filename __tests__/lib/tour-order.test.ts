import { hotelBudgetNote, hotelsAloneUsd } from '@/lib/hotel-budget-note';
import { orderTourStops } from '@/lib/tour-order';
import type { TripStop } from '@/types/trip';

describe('orderTourStops', () => {
  it('walks to the nearest stop instead of zigzagging', () => {
    const ordered = orderTourStops([
      { name: 'Centre', lat: 48.208, lng: 16.373, order: 1 },
      { name: 'Prater', lat: 48.216, lng: 16.4, order: 2 },
      { name: 'Next door', lat: 48.209, lng: 16.374, order: 3 },
    ]);
    expect(ordered.map((stop) => stop.name)).toEqual(['Centre', 'Next door', 'Prater']);
    expect(ordered.map((stop) => stop.order)).toEqual([1, 2, 3]);
  });
});

describe('hotelBudgetNote', () => {
  const stop = (id: string, nights: number): TripStop => ({
    id,
    destination: id,
    city: id,
    startDate: '2027-09-17',
    endDate: '2027-09-26',
    nights,
  });

  it('warns when the low hotel bands already pass the budget', () => {
    const suggestions = {
      multiStop: true,
      overview: {},
      stopPreviews: [
        { destination: 'Budapest', hotelBand: { min: 120, max: 180 } },
        { destination: 'Vienna', hotelBand: { min: 140, max: 200 } },
      ],
    };
    const estimate = hotelsAloneUsd([stop('Budapest', 9), stop('Vienna', 10)], suggestions);
    expect(estimate).toBe(9 * 150 + 10 * 170);
    expect(hotelBudgetNote(estimate, 2000)).toMatch(/Hotels alone are about \$3,050 at mid-range prices, more than your \$2,000 budget/);
    expect(hotelBudgetNote(estimate, 4000)).toBeNull();
  });

  it('counts flights for the whole party, so hotels under the budget can still warn', () => {
    expect(hotelBudgetNote(2735, 3000)).toBeNull();
    expect(hotelBudgetNote(2735, 3000, 2000)).toBe(
      'Hotels and flights are about $4,735, more than your $3,000 budget. Consider raising it.'
    );
  });
});
