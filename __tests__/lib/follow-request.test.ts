import {
  askedToStayInOneArea,
  checkRouteAgainstRequest,
  isCountryDestination,
  requestPhrases,
  requestRuleText,
  countryRouteRules,
} from '@/lib/follow-request';
import { stopCountRange } from '@/lib/trip-stop-scale';

describe('follow the request', () => {
  it('treats Indonesia as a country and Bali as not a country', () => {
    expect(isCountryDestination('Indonesia')).toBe(true);
    expect(isCountryDestination('Bali')).toBe(false);
    expect(askedToStayInOneArea('diving')).toBe(false);
    expect(askedToStayInOneArea('stay on one island')).toBe(true);
  });

  it('does not treat country counts, weeks, or budget words as activities to cover', () => {
    expect(requestPhrases('6 countries in Southeast Asia, ~6 weeks, mid budget')).toEqual([]);
    expect(requestPhrases('food, mid budget')).toEqual(['food']);
  });

  it('reads the Indonesia request as separate things to cover', () => {
    expect(requestPhrases('water activities and jungle safaris in multiple islands')).toEqual([
      'water activities',
      'jungle safaris',
    ]);
    expect(requestRuleText('water activities and jungle safaris in multiple islands')).toContain(
      'jungle safaris'
    );
  });

  it('reads the tester wording, including the typo, as water and land activities', () => {
    expect(
      requestPhrases('5 week trip to Indonesia with water activities and land activies')
    ).toEqual(['water activities', 'land activies']);
    expect(
      requestRuleText('5 week trip to Indonesia with water activities and land activies')
    ).toContain('jungle, wildlife, volcanoes, or hiking');
    expect(countryRouteRules('5 week trip to Indonesia with water activities and land activies')).toContain(
      'best-known places'
    );
    expect(countryRouteRules('5 week trip to Indonesia with water activities and land activies')).toContain(
      'signature experience'
    );
  });

  it('flags a Bali beach route for the vague land-activities request', () => {
    const check = checkRouteAgainstRequest(
      {
        stops: ['Amed', 'Nusa Lembongan', 'Canggu', 'Seminyak'],
        stopRegions: ['Bali', 'Bali', 'Bali', 'Bali'],
        whyItFits: 'Beach towns for water activities and land activities.',
        description: 'A Bali beach loop.',
      },
      {
        destination: 'Indonesia',
        nights: 35,
        details: '5 week trip to Indonesia with water activities and land activies',
      }
    );
    expect(check.ok).toBe(false);
    expect(check.notes.join(' ')).toMatch(/land activities|beach towns|one region or island/);
  });

  it('accepts a varied Indonesia route that names real land and water activities', () => {
    const check = checkRouteAgainstRequest(
      {
        stops: ['Ubud', 'Labuan Bajo', 'Bukit Lawang', 'Cemorolawang'],
        stopRegions: ['Bali', 'Flores', 'Sumatra', 'Java'],
        whyItFits: 'Ubud for jungle walks, Labuan Bajo for diving, Bukit Lawang for orangutans, Cemorolawang for volcano hiking.',
        description: 'Islands across Indonesia.',
      },
      {
        destination: 'Indonesia',
        nights: 35,
        details: '5 week trip to Indonesia with water activities and land activies',
      }
    );
    expect(check.ok).toBe(true);
  });

  it('flags a Bali-only beach route for a 35-night Indonesia trip', () => {
    const check = checkRouteAgainstRequest(
      {
        stops: ['Amed', 'Nusa Lembongan', 'Canggu', 'Seminyak', 'Nusa Dua', 'Sanur', 'Nusa Penida'],
        whyItFits: 'Beach towns around Bali.',
        description: 'A Bali beach loop.',
      },
      {
        destination: 'Indonesia',
        nights: 35,
        details: 'water activities and jungle safaris in multiple islands',
      }
    );
    expect(check.ok).toBe(false);
    expect(check.notes.join(' ')).toMatch(/stops/);
    expect(check.notes.join(' ')).toMatch(/beach towns|multiple islands|water activities|jungle safaris/);
    expect(stopCountRange(35)).toEqual({ min: 4, max: 5, target: 4 });
  });

  it('accepts a spread Indonesia route that covers water and jungle', () => {
    const check = checkRouteAgainstRequest(
      {
        stops: ['Ubud', 'Labuan Bajo', 'Bukit Lawang', 'Raja Ampat'],
        stopRegions: ['Bali', 'Flores', 'Sumatra', 'Raja Ampat'],
        whyItFits: 'Ubud for jungle walks, Labuan Bajo for diving, Raja Ampat for snorkelling, Bukit Lawang for jungle safaris.',
        description: 'Islands across Indonesia.',
      },
      {
        destination: 'Indonesia',
        nights: 35,
        details: 'water activities and jungle safaris in multiple islands',
      }
    );
    expect(check.ok).toBe(true);
  });

  it('flags a stop that leaves the chosen country', () => {
    const check = checkRouteAgainstRequest(
      {
        stops: ['Ubud', 'Nusa Lembongan', 'Batu', 'Kota Kinabalu'],
        stopRegions: ['Bali', 'Nusa Islands', 'Java', 'Borneo'],
        whyItFits: 'Ubud for jungle safaris, Nusa Lembongan for water activities.',
      },
      {
        destination: 'Indonesia',
        nights: 35,
        details: 'water activities and jungle safaris in multiple islands',
      }
    );
    expect(check.ok).toBe(false);
    expect(check.notes.join(' ')).toMatch(/Kota Kinabalu/);
  });

  it('rejects island names as stops and vague activity wording', () => {
    const check = checkRouteAgainstRequest(
      {
        stops: ['Bali', 'Gili Trawangan', 'Labuan Bajo', 'Flores'],
        stopRegions: ['Bali', 'Gili Islands', 'Flores', 'Flores'],
        whyItFits: 'Gili Islands provide water activities, while Flores caters for land adventures.',
      },
      {
        destination: 'Indonesia',
        nights: 35,
        details: '5 week trip to Indonesia with water activities and land activies',
      }
    );
    expect(check.ok).toBe(false);
    expect(check.notes.join(' ')).toMatch(/Bali|Flores|vague request|water activity|land activity/);
  });

  it('requires every asked country on a multi-country route', () => {
    const check = checkRouteAgainstRequest(
      {
        stops: ['Bangkok', 'Chiang Mai', 'Hanoi', 'Hoi An', 'Siem Reap', 'Luang Prabang'],
        stopCountries: ['Thailand', 'Thailand', 'Vietnam', 'Vietnam', 'Cambodia', 'Laos'],
        whyItFits: 'Six countries across mainland Southeast Asia.',
      },
      {
        destination: 'Southeast Asia',
        nights: 42,
        details: '6 countries in Southeast Asia, ~6 weeks, mid budget',
        tripType: 'multi-country',
        numberOfStops: 6,
      }
    );
    expect(check.ok).toBe(false);
    expect(check.notes.join(' ')).toMatch(/4 countries|asks for 6/);
    const full = checkRouteAgainstRequest(
      {
        stops: ['Bangkok', 'Hanoi', 'Siem Reap', 'Luang Prabang', 'Kuala Lumpur', 'Singapore'],
        stopCountries: ['Thailand', 'Vietnam', 'Cambodia', 'Laos', 'Malaysia', 'Singapore'],
        whyItFits: 'One town in each of the six countries.',
      },
      {
        destination: 'Southeast Asia',
        nights: 42,
        details: '6 countries in Southeast Asia, ~6 weeks, mid budget',
        tripType: 'multi-country',
        numberOfStops: 6,
      }
    );
    expect(full.ok).toBe(true);
  });

  it('still allows a real island town such as Gili Trawangan', () => {
    const check = checkRouteAgainstRequest(
      {
        stops: ['Ubud', 'Gili Trawangan', 'Labuan Bajo', 'Bukit Lawang'],
        stopRegions: ['Bali', 'Lombok', 'Flores', 'Sumatra'],
        whyItFits: 'Ubud for jungle walks, Gili Trawangan for diving, Labuan Bajo for Komodo, Bukit Lawang for orangutans.',
      },
      {
        destination: 'Indonesia',
        nights: 35,
        details: '5 week trip to Indonesia with water activities and land activies',
      }
    );
    expect(check.notes.join(' ')).not.toMatch(/instead of a town/);
  });
});
