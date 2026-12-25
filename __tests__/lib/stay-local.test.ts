import { buildBookOffers } from '@/lib/book-offers';
import { fallbackTravelNote } from '@/lib/itinerary-travel-note';
import { planTripStepNumber, visiblePlanTripSteps } from '@/lib/plan-trip-steps';
import {
  countriesDiffer,
  formatGroundTravel,
  isHomePlace,
  normalizeStayLocalSuggestion,
  stayLocalChecklist,
  stayLocalSystemPrompt,
} from '@/lib/stay-local';

describe('stay local plan steps', () => {
  it('asks how far after the home city and hides the destination step', () => {
    expect(visiblePlanTripSteps('local')).toEqual([
      'kind',
      'origin',
      'range',
      'dates',
      'party',
      'budget',
      'vibes',
      'details',
    ]);
    expect(planTripStepNumber('local', 'range')).toBe(3);
    expect(planTripStepNumber('single', 'destination')).toBe(3);
  });
});

describe('stay local ground travel', () => {
  it('formats a ferry time and drops airfare from a suggestion', () => {
    const suggestion = normalizeStayLocalSuggestion(
      {
        destination: 'Bowen Island',
        city: 'Bowen Island',
        country: 'Canada',
        originCountry: 'Canada',
        description: 'A short ferry ride. Book a flight if you want.',
        whyItFits: 'Easy from the north shore.',
        highlights: ['Ferry deck', 'A flight deal'],
        groundTravel: { mode: 'ferry', minutes: 20 },
        flightBand: { min: 200, max: 400 },
        stops: ['Bowen Island', 'Squamish'],
      },
      'day',
      'North Vancouver, BC'
    );

    expect(suggestion.flightBand).toBeUndefined();
    expect(suggestion.stops).toBeUndefined();
    expect(suggestion.description).toBe('A short ferry ride.');
    expect(formatGroundTravel(suggestion.groundTravel as { mode: 'ferry'; minutes: number; label: string })).toBe(
      'Ferry · about 20 min'
    );
  });

  it('does not treat the home city as a day trip', () => {
    expect(isHomePlace('North Vancouver', 'North Vancouver, BC')).toBe(true);
    expect(isHomePlace('Squamish', 'North Vancouver, BC')).toBe(false);
  });

  it('shows passport lines only when a weekend crosses a border', () => {
    expect(countriesDiffer('Canada', 'United States')).toBe(true);
    expect(countriesDiffer('British Columbia', 'Washington')).toBe(true);
    expect(countriesDiffer('Canada', 'British Columbia')).toBe(false);
    expect(stayLocalChecklist('weekend', 'Canada', 'United States')).toEqual(
      expect.arrayContaining([
        'Check passport expiry (6 months from travel)',
        'Check visa requirements',
      ])
    );
    expect(stayLocalChecklist('weekend', 'Canada', 'Canada').join(' ')).not.toMatch(/passport|visa|flight/i);
    expect(stayLocalChecklist('in-town').join(' ')).not.toMatch(/passport|visa|flight|airport/i);
    expect(stayLocalChecklist('day', 'Canada', 'Canada').join(' ')).not.toMatch(/passport|flight/i);
  });
});

describe('stay local book tab', () => {
  it('keeps hotels and tours in town and drops flights and car hire', () => {
    const cards = buildBookOffers({
      place: 'North Vancouver, Canada',
      linkDestination: 'North Vancouver',
      stayLocal: 'in-town',
    });
    expect(cards.map((card) => card.type)).toEqual(['tours', 'experiences', 'hotels']);
    expect(cards.find((card) => card.type === 'hotels')?.title).toMatch(/if you stay over/);
  });

  it('drops the flights card for a weekend away and keeps car hire', () => {
    const types = buildBookOffers({
      place: 'Tofino, Canada',
      linkDestination: 'Tofino',
      stayLocal: 'weekend',
    }).map((card) => card.type);
    expect(types).not.toContain('flights');
    expect(types).toContain('cars');
    expect(types).toContain('hotels');
  });
});

describe('stay local route prompt', () => {
  it('asks Terra for places only', () => {
    const prompt = stayLocalSystemPrompt('weekend', 'Vancouver');
    expect(prompt).toMatch(/places only/i);
    expect(prompt).not.toMatch(/highlights \(3-4/);
    expect(prompt).toMatch(/Do not write descriptions, highlights/);
  });
});

describe('stay local travel notes', () => {
  it('does not mention an airport for an in-town day', () => {
    const note = fallbackTravelNote('both', {
      city: 'North Vancouver',
      isLastStop: true,
      stayLocal: 'in-town',
      homeCity: 'North Vancouver',
    });
    expect(note.toLowerCase()).not.toMatch(/airport|flight|airfare|flying/);
  });
});
