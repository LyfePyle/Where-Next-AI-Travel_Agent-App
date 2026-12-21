import {
  buildPlanTripHrefFromHints,
  cleanDestinationText,
  guessDestinationFromText,
  guessHomeTripHints,
  isRegionDestination,
  planTripHrefFromPrompt,
} from '@/lib/home-trip-hints';
import {
  parsePlanTripSearchParams,
  planTripHrefFromQueryRecord,
  planTripHrefFromSearchParams,
} from '@/lib/plan-trip-params';

const SEA_CHIP = '6 countries in Southeast Asia, ~6 weeks, mid budget';

describe('region destinations', () => {
  it('strips a trailing comma and treats the name as a region, not a city', () => {
    expect(cleanDestinationText('North America,')).toBe('North America');
    expect(cleanDestinationText('  Southeast Asia,  ')).toBe('Southeast Asia');
    expect(isRegionDestination('North America,')).toBe(true);
    expect(isRegionDestination('Europe')).toBe(true);
    expect(isRegionDestination('London')).toBe(false);
    expect(cleanDestinationText('London, England')).toBe('London, England');
  });
});

describe('guessHomeTripHints', () => {
  it('keeps the Southeast Asia chip as a multi-city region, not Bali', () => {
    const hints = guessHomeTripHints(
      SEA_CHIP,
      'Start in Bali, then Bangkok, Singapore, and Hanoi on a six-week loop.'
    );
    expect(hints.destination).toBe('Southeast Asia');
    expect(hints.tripType).toBe('multi-city');
    expect(hints.tripDurationNights).toBe(42);
    expect(hints.budgetAmount).toBe(4500);
    expect(hints.numberOfStops).toBe(6);
  });

  it('still picks a single city when the prompt is one destination', () => {
    expect(guessDestinationFromText('A week in Tokyo for food')).toBe('Tokyo');
    expect(guessHomeTripHints('A week in Tokyo for food').tripType).toBe('single');
  });
});

describe('buildPlanTripHrefFromHints', () => {
  it('passes tripType, duration, budget, and the chip copy to Plan Trip', () => {
    const hints = guessHomeTripHints(SEA_CHIP);
    const href = buildPlanTripHrefFromHints(hints, { additionalDetails: SEA_CHIP });
    const qs = new URLSearchParams(href.split('?')[1]);
    expect(qs.get('destination')).toBe('Southeast Asia');
    expect(qs.get('tripType')).toBe('multi-city');
    expect(qs.get('tripDuration')).toBe('42');
    expect(qs.get('budgetAmount')).toBe('4500');
    expect(qs.get('numberOfStops')).toBe('6');
    expect(qs.get('additionalDetails')).toBe(SEA_CHIP);
  });
});

describe('planTripHrefFromPrompt', () => {
  it('opens a blank planner when the sentence is empty', () => {
    expect(planTripHrefFromPrompt('  ')).toBe('/plan-trip');
  });

  it('sends the Southeast Asia chip straight to a pre-filled planner', () => {
    const href = planTripHrefFromPrompt(SEA_CHIP);
    const qs = new URLSearchParams(href.split('?')[1]);
    expect(qs.get('destination')).toBe('Southeast Asia');
    expect(qs.get('tripType')).toBe('multi-city');
    expect(qs.get('tripDuration')).toBe('42');
    expect(qs.get('budgetAmount')).toBe('4500');
    expect(qs.get('numberOfStops')).toBe('6');
    expect(qs.get('additionalDetails')).toBe(SEA_CHIP);
  });
});

describe('parsePlanTripSearchParams', () => {
  it('pre-fills Plan Trip from the params Suggestions already writes', () => {
    const params = new URLSearchParams({
      destination: 'Southeast Asia',
      tripType: 'multi-city',
      tripDuration: '42',
      budgetAmount: '4500',
      additionalDetails: SEA_CHIP,
      numberOfStops: '6',
    });
    const now = new Date('2026-08-19T12:00:00.000Z');
    const prefill = parsePlanTripSearchParams(params, ['nature'], now);
    expect(prefill.tripStyle).toBe('multi');
    expect(prefill.destination).toBe('Southeast Asia');
    expect(prefill.budget).toBe(4500);
    expect(prefill.additionalDetails).toBe(SEA_CHIP);
    expect(prefill.numberOfStops).toBe(6);
    expect(prefill.startDate).toBe('2026-09-16');
    expect(prefill.endDate).toBe('2026-10-28');
  });

  it('cleans Bali Island on the way back to Plan Trip', () => {
    const params = new URLSearchParams({
      destination: 'Bali Island, Indonesia',
      tripType: 'single',
    });
    const prefill = parsePlanTripSearchParams(params, [], new Date('2026-08-19T12:00:00.000Z'));
    expect(prefill.destination).toBe('Bali, Indonesia');
  });

  it('lets explicit dates win over tripDuration', () => {
    const params = new URLSearchParams({
      tripType: 'single',
      tripDuration: '7',
      startDate: '2026-11-01',
      endDate: '2026-11-10',
    });
    const prefill = parsePlanTripSearchParams(params, [], new Date('2026-08-19T12:00:00.000Z'));
    expect(prefill.startDate).toBe('2026-11-01');
    expect(prefill.endDate).toBe('2026-11-10');
  });

  it('rehydrates origin, party size, and named multi-city stops', () => {
    const stops = [
      { id: 'stop-a', destination: 'Bangkok', startDate: '2026-09-01', endDate: '2026-09-08' },
      { id: 'stop-b', destination: 'Hanoi', startDate: '2026-09-08', endDate: '2026-09-15' },
    ];
    const params = new URLSearchParams({
      from: 'Vancouver',
      adults: '3',
      kids: '1',
      stops: JSON.stringify(stops),
    });
    const prefill = parsePlanTripSearchParams(params, [], new Date('2026-08-19T12:00:00.000Z'));
    expect(prefill.origin).toBe('Vancouver');
    expect(prefill.adults).toBe(3);
    expect(prefill.kids).toBe(1);
    expect(prefill.tripStyle).toBe('multi');
    expect(prefill.numberOfStops).toBe(2);
    expect(prefill.stops).toEqual(stops);
  });

  it('ignores a single named stop so Plan Trip does not dump a region into StopsBuilder', () => {
    const params = new URLSearchParams({
      destination: 'Southeast Asia',
      stops: JSON.stringify([{ id: 'stop-main', destination: 'Southeast Asia' }]),
      numberOfStops: '6',
    });
    const prefill = parsePlanTripSearchParams(params, [], new Date('2026-08-19T12:00:00.000Z'));
    expect(prefill.stops).toBeUndefined();
    expect(prefill.numberOfStops).toBe(6);
    expect(prefill.destination).toBe('Southeast Asia');
  });
});

describe('planTripHrefFromSearchParams', () => {
  it('keeps the Suggestions query so Plan Trip can rehydrate', () => {
    const params = new URLSearchParams({
      from: 'Vancouver',
      destination: 'Tokyo',
      budgetAmount: '4500',
    });
    expect(planTripHrefFromSearchParams(params)).toBe(
      '/plan-trip?from=Vancouver&destination=Tokyo&budgetAmount=4500'
    );
  });

  it('falls back to a clean Plan Trip URL when Suggestions has no query', () => {
    expect(planTripHrefFromSearchParams(new URLSearchParams())).toBe('/plan-trip');
  });
});

describe('planTripHrefFromQueryRecord', () => {
  it('builds the Back href from Next.js server searchParams', () => {
    expect(
      planTripHrefFromQueryRecord({
        from: 'Vancouver',
        destination: 'Bali, Indonesia',
        vibes: 'relaxing,spiritual,beach',
      })
    ).toBe('/plan-trip?from=Vancouver&destination=Bali%2C+Indonesia&vibes=relaxing%2Cspiritual%2Cbeach');
  });

  it('keeps repeated keys and ignores empty values', () => {
    expect(
      planTripHrefFromQueryRecord({
        vibes: ['relaxing', 'beach'],
        destination: undefined,
      })
    ).toBe('/plan-trip?vibes=relaxing&vibes=beach');
  });
});
