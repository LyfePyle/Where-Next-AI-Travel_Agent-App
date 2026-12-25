import {
  applyStayTierToSuggestions,
  budgetFitHeadline,
  budgetFitState,
  dailyCostsUsd,
  groundTravelUsd,
  heuristicFlightsUsd,
  hotelBandForPlace,
  planCostBreakdown,
  planningBudgetUsd,
  shortenStopsToNights,
  suggestedTripBudgetUsd,
  budgetFarAbovePlan,
  budgetLeftoverUsd,
} from '@/lib/budget-fit';
import { flightsForPartyUsd, hotelsAloneUsd, tripPlanCosts } from '@/lib/hotel-budget-note';
import type { TripStop } from '@/types/trip';

const stop = (
  id: string,
  destination: string,
  nights: number,
  startDate: string,
  country?: string
): TripStop => {
  const end = new Date(`${startDate}T12:00:00.000Z`);
  end.setUTCDate(end.getUTCDate() + nights);
  return {
    id,
    destination,
    city: destination.split(',')[0],
    country,
    startDate,
    endDate: end.toISOString().slice(0, 10),
    nights,
  };
};

describe('budget fit', () => {
  const budapest = [
    stop('b', 'Budapest, Hungary', 10, '2027-09-17', 'Hungary'),
    stop('r', 'Bratislava, Slovakia', 8, '2027-09-27', 'Slovakia'),
    stop('v', 'Vienna, Austria', 10, '2027-10-05', 'Austria'),
  ];

  it('uses destination hotel tiers instead of a fixed central range', () => {
    expect(hotelBandForPlace('Ubud, Indonesia', 'budget')).toEqual(
      expect.objectContaining({ min: 45, max: 75, style: 'Budget stay' })
    );
    expect(hotelBandForPlace('Ubud, Indonesia', 'mid')).toEqual(
      expect.objectContaining({ min: 90, max: 150, style: 'Mid-range' })
    );
    expect(hotelBandForPlace('Budapest, Hungary', 'mid')).toEqual(
      expect.objectContaining({ min: 90, max: 140 })
    );
    expect(hotelBandForPlace('Ubud, Indonesia', 'budget').style).toBe('Budget stay');
  });

  it('adds flights, stays, and daily costs for the whole party', () => {
    const breakdown = planCostBreakdown({
      stops: budapest,
      travelers: 2,
      flightsUsd: 2200,
      stayTier: 'mid',
    });
    expect(breakdown.flights).toBe(2200);
    expect(breakdown.stays).toBeGreaterThan(2000);
    expect(breakdown.daily).toBe(dailyCostsUsd(budapest, 2));
    expect(breakdown.total).toBe(breakdown.flights + breakdown.stays + breakdown.daily);
  });

  it('shows how far a $3,000 28-night Europe trip is over budget', () => {
    const state = budgetFitState({
      budget: 3000,
      stops: budapest,
      travelers: 2,
      flightsUsd: 2200,
      stayTier: 'mid',
    });
    expect(state).not.toBeNull();
    expect(state!.overBy).toBeGreaterThan(2000);
    expect(budgetFitHeadline(state!)).toMatch(/This plan is about \$[\d,]+ over your \$3,000 budget/);
    expect(state!.raiseTo).toBeGreaterThan(3000);
    expect(state!.budgetNightly).toBeGreaterThan(0);
    expect(state!.stayTier).toBe('mid');
    expect(state!.shortenToNights).toBeNull();
    expect(state!.flightsLengthNote).toMatch(
      /Flights alone are about \$2,200, so this length needs about \$/
    );
  });

  it('keeps the budget-stays tier on an over-budget plan', () => {
    const state = budgetFitState({
      budget: 3000,
      stops: budapest,
      travelers: 2,
      flightsUsd: 2200,
      stayTier: 'budget',
    });
    expect(state).not.toBeNull();
    expect(state!.stayTier).toBe('budget');
  });

  it('still offers shorten when more than half the nights can stay', () => {
    const short = [
      stop('b', 'Budapest, Hungary', 4, '2027-09-17', 'Hungary'),
      stop('r', 'Bratislava, Slovakia', 3, '2027-09-21', 'Slovakia'),
      stop('v', 'Vienna, Austria', 3, '2027-09-24', 'Austria'),
    ];
    const state = budgetFitState({
      budget: 3000,
      stops: short,
      travelers: 2,
      flightsUsd: 1600,
      stayTier: 'mid',
    });
    expect(state).not.toBeNull();
    expect(state!.shortenToNights).not.toBeNull();
    expect(state!.shortenToNights!).toBeGreaterThanOrEqual(5);
    expect(state!.flightsLengthNote).toBeNull();
  });

  it('does not price an international trip as a drive from Vancouver', () => {
    const cases = [
      [
        stop('bl', 'Bukit Lawang, Indonesia', 7, '2027-04-01', 'Indonesia'),
        stop('y', 'Yogyakarta, Indonesia', 7, '2027-04-08', 'Indonesia'),
        stop('u', 'Ubud, Indonesia', 7, '2027-04-15', 'Indonesia'),
        stop('k', 'Kuta Lombok, Indonesia', 7, '2027-04-22', 'Indonesia'),
        stop('lb', 'Labuan Bajo, Indonesia', 7, '2027-04-29', 'Indonesia'),
      ],
      [
        stop('lf', 'La Fortuna, Costa Rica', 4, '2027-04-01', 'Costa Rica'),
        stop('mv', 'Monteverde, Costa Rica', 4, '2027-04-05', 'Costa Rica'),
      ],
      [
        stop('a', 'Antigua, Guatemala', 4, '2027-04-01', 'Guatemala'),
        stop('f', 'Flores, Guatemala', 4, '2027-04-05', 'Guatemala'),
      ],
      [
        stop('b', 'Boquete, Panama', 4, '2027-04-01', 'Panama'),
        stop('bt', 'Bocas del Toro, Panama', 4, '2027-04-05', 'Panama'),
      ],
    ];
    for (const stops of cases) {
      for (const origin of ['Vancouver', 'Vancouver, Canada']) {
        expect(groundTravelUsd(stops, 2, origin)).toBeNull();
        expect(heuristicFlightsUsd(stops, 2, origin)).toBeGreaterThanOrEqual(700);
      }
      expect(heuristicFlightsUsd(stops, 2, 'Vancouver')).toBe(
        heuristicFlightsUsd(stops, 2, 'Vancouver, Canada')
      );
    }
  });

  it('keeps Vancouver-Tofino-Victoria as a ground trip', () => {
    const stops = [
      stop('t', 'Tofino, Canada', 2, '2027-01-18', 'Canada'),
      stop('v', 'Victoria, Canada', 2, '2027-01-20', 'Canada'),
    ];
    expect(groundTravelUsd(stops, 2, 'Vancouver')).not.toBeNull();
    expect(groundTravelUsd(stops, 2, 'Vancouver, Canada')).toBe(
      groundTravelUsd(stops, 2, 'Vancouver')
    );
    expect(heuristicFlightsUsd(stops, 2, 'Vancouver')).toBeLessThan(400);
  });

  it('prices a Tofino weekend from Vancouver without airfare', () => {
    const stops = [stop('t', 'Tofino', 2, '2027-01-18')];
    const suggested = suggestedTripBudgetUsd({
      stops,
      travelers: 2,
      origin: 'Vancouver',
    });
    expect(suggested).toBeGreaterThanOrEqual(1000);
    expect(suggested).toBeLessThanOrEqual(1500);
    expect(heuristicFlightsUsd(stops, 2, 'Vancouver')).toBeLessThan(400);
  });

  it('suggests a realistic budget instead of $3,000', () => {
    const suggested = suggestedTripBudgetUsd({
      stops: budapest,
      travelers: 2,
      origin: 'Vancouver',
    });
    expect(suggested).toBeGreaterThan(5000);
    expect(suggested).not.toBe(3000);
  });

  it('does not treat a leftover budget as a higher plan cost', () => {
    expect(budgetFarAbovePlan(14250, 6250)).toBe(true);
    expect(budgetLeftoverUsd(14250, 6250)).toBe(8000);
    expect(
      planningBudgetUsd({
        budget: 14250,
        stops: budapest,
        travelers: 2,
        origin: 'Vancouver',
      })
    ).toBe(
      suggestedTripBudgetUsd({
        stops: budapest,
        travelers: 2,
        origin: 'Vancouver',
      })
    );
  });

  it('shortens nights without dropping a stop', () => {
    const shortened = shortenStopsToNights(budapest, 14);
    expect(shortened).toHaveLength(3);
    expect(shortened.reduce((sum, item) => sum + (item.nights ?? 0), 0)).toBe(14);
    expect(shortened.every((item) => (item.nights ?? 0) >= 1)).toBe(true);
  });

  it('overlays mid-range hotel bands onto stored previews', () => {
    const fitted = applyStayTierToSuggestions(
      {
        multiStop: true,
        overview: { hotelBand: { min: 110, max: 160, area: 'central' } },
        stopPreviews: [{ destination: 'Ubud, Indonesia', hotelBand: { min: 110, max: 160 } }],
      },
      [stop('u', 'Ubud, Indonesia', 4, '2027-05-20', 'Indonesia')],
      'mid'
    ) as { stopPreviews: Array<{ hotelBand: { min: number; max: number } }> };
    expect(fitted.stopPreviews[0].hotelBand.min).toBe(90);
    expect(fitted.stopPreviews[0].hotelBand.max).toBe(150);
  });

  it('keeps a party flight total from being doubled', () => {
    expect(
      flightsForPartyUsd({ flightBand: { min: 2000, max: 2400 }, flightBandScope: 'party' }, 2)
    ).toBe(2200);
    expect(flightsForPartyUsd({ flightBand: { min: 800, max: 1200 } }, 2)).toBe(2000);
  });

  it('prices Indonesia stays from the island tier, not $110–160', () => {
    const stops = [stop('u', 'Ubud, Indonesia', 10, '2027-05-20', 'Indonesia')];
    const { breakdown } = tripPlanCosts({
      stops,
      suggestions: {
        hotelBand: { min: 110, max: 160 },
        flightBand: { min: 1400, max: 1400 },
        flightBandScope: 'party',
      },
      travelers: 2,
    });
    expect(breakdown.stays).toBe(hotelsAloneUsd(stops, applyStayTierToSuggestions(
      { hotelBand: { min: 110, max: 160 } },
      stops,
      'mid'
    )));
    expect(breakdown.stays).toBe(1200);
    expect(breakdown.stays).toBeLessThan(1350);
  });
});
