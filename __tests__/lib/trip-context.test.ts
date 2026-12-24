import {
  deriveTravelScope,
  isMissingHomeColumnError,
  legWithMode,
  resolveTripContext,
  suggestTripLegs,
} from '@/lib/trip-context';
import type { TripStop } from '@/types/trip';

function stop(id: string, city: string, country: string, lat?: number, lng?: number): TripStop {
  return {
    id,
    city,
    country,
    destination: `${city}, ${country}`,
    startDate: '2027-03-20',
    endDate: '2027-03-24',
    lat,
    lng,
  };
}

describe('travel scope and legs', () => {
  it('treats an in-town North Vancouver trip as local with no legs', () => {
    const context = resolveTripContext({
      originLabel: 'North Vancouver',
      stops: [stop('stop-home', 'North Vancouver', 'Canada')],
      localRange: 'in-town',
    });
    expect(context.scope).toBe('local');
    expect(context.legs).toEqual([]);
  });

  it('suggests a ferry to Victoria, a drive to Tofino, and a ferry home', () => {
    const stops = [
      stop('vic', 'Victoria', 'Canada'),
      stop('tof', 'Tofino', 'Canada'),
    ];
    const context = resolveTripContext({
      originLabel: 'North Vancouver, British Columbia, Canada',
      stops,
    });
    expect(context.scope).toBe('domestic');
    expect(context.legs.map((leg) => [leg.mode, leg.note])).toEqual([
      ['ferry', 'BC Ferries Tsawwassen→Swartz Bay'],
      ['drive', 'Drive BC-1 N then BC-4 W'],
      ['ferry', 'Drive to Nanaimo, then BC Ferries Departure Bay→Horseshoe Bay'],
    ]);
    const flown = legWithMode(context.legs[0], 'fly');
    expect(flown.mode).toBe('fly');
    expect(flown.gateway).toBe('YYJ');
    expect(flown.note).toContain('YYJ');
  });

  it('drives from Calgary to Banff', () => {
    const legs = suggestTripLegs({
      originLabel: 'Calgary, Canada',
      originLat: 51.0447,
      originLng: -114.0719,
      stops: [stop('banff', 'Banff', 'Canada', 51.1784, -115.5708)],
      scope: 'domestic',
    });
    expect(legs.every((leg) => leg.mode === 'drive')).toBe(true);
  });

  it('flies to Calgary for Banff and never names the park as an airport', () => {
    const context = resolveTripContext({
      originLabel: 'North Vancouver',
      stops: [stop('banff', 'Banff National Park', 'Canada', 51.1784, -115.5708)],
    });
    expect(context.scope).toBe('domestic');
    expect(context.legs[0]).toMatchObject({
      mode: 'fly',
      gateway: 'YYC',
      gatewayName: 'Calgary',
    });
    expect(context.legs[0].note).toContain('YVR→YYC');
    expect(context.legs.some((leg) => leg.mode === 'drive' && /Banff/.test(leg.toLabel))).toBe(true);
    expect(context.legs[context.legs.length - 1].note).toContain('YYC→YVR');
    expect(context.legs[0].note).not.toMatch(/Banff National Park/);
    const back = suggestTripLegs({
      originLabel: 'North Vancouver',
      stops: [stop('banff', 'Banff National Park', 'Canada', 51.1784, -115.5708)],
      scope: 'domestic',
    });
    expect(back[back.length - 1].gateway).toBe('YYC');
  });

  it('treats Lucerne as an international flight via Zurich', () => {
    const scope = deriveTravelScope({
      originLabel: 'North Vancouver',
      stops: [stop('luzern', 'Lucerne', 'Switzerland')],
    });
    expect(scope).toBe('international');
    const legs = suggestTripLegs({
      originLabel: 'North Vancouver',
      stops: [stop('luzern', 'Lucerne', 'Switzerland')],
      scope,
    });
    expect(legs[0].mode).toBe('fly');
    expect(legs[0].gateway).toBe('ZRH');
    expect(legs[0].note).toContain('YVR→ZRH');
  });

  it('keeps a saved mode override when the stops have not changed', () => {
    const stops = [stop('banff', 'Banff National Park', 'Canada', 51.1784, -115.5708)];
    const first = resolveTripContext({
      originLabel: 'North Vancouver',
      originLat: 49.32,
      originLng: -123.07,
      stops,
    });
    const overridden = legWithMode(first.legs[0], 'drive');
    const again = resolveTripContext({
      originLabel: 'North Vancouver',
      originLat: 49.32,
      originLng: -123.07,
      stops,
      storedLegs: [overridden, first.legs[1]],
    });
    expect(again.legs[0].mode).toBe('drive');
    expect(again.legs[0].source).toBe('user');
    expect(again.legs[again.legs.length - 1].mode).toBe('fly');
  });

  it('treats a missing home column as the SQL warning, and any other missing column as a real error', () => {
    expect(
      isMissingHomeColumnError({
        code: 'PGRST204',
        message: "Could not find the 'home_city' column of 'profiles' in the schema cache",
      })
    ).toBe(true);
    expect(
      isMissingHomeColumnError({
        code: '42703',
        message: 'column "home_lat" of relation "profiles" does not exist',
      })
    ).toBe(true);
    expect(
      isMissingHomeColumnError({
        code: 'PGRST204',
        message: "Could not find the 'updated_at' column of 'profiles' in the schema cache",
      })
    ).toBe(false);
    expect(
      isMissingHomeColumnError({
        code: '42501',
        message: 'new row violates row-level security policy for table "profiles"',
      })
    ).toBe(false);
  });

  it('flies an ocean crossing and a leg over 1,000 km, and keeps a short drive', () => {
    const ocean = resolveTripContext({
      originLabel: 'Vancouver, British Columbia, Canada',
      originLat: 49.28,
      originLng: -123.12,
      stops: [stop('bud', 'Budapest', 'Hungary')],
    });
    expect(ocean.legs[0].mode).toBe('fly');
    expect(ocean.legs[0].note).not.toMatch(/^Drive/);
    const forced = legWithMode(ocean.legs[0], 'drive');
    expect(forced.mode).toBe('fly');
    const savedDrive = resolveTripContext({
      originLabel: 'Vancouver, British Columbia, Canada',
      stops: [stop('bud', 'Budapest', 'Hungary')],
      storedLegs: [{ ...ocean.legs[0], mode: 'drive', source: 'user', note: 'Drive.' }],
    });
    expect(savedDrive.legs[0].mode).toBe('fly');

    const between = resolveTripContext({
      originLabel: 'Vancouver, British Columbia, Canada',
      originLat: 49.28,
      originLng: -123.12,
      stops: [
        { ...stop('bud', 'Budapest', 'Hungary'), lat: 47.5, lng: 19.04 },
        { ...stop('bra', 'Bratislava', 'Slovakia'), lat: 48.15, lng: 17.11 },
        { ...stop('vie', 'Vienna', 'Austria'), lat: 48.21, lng: 16.37 },
      ],
    });
    expect(between.legs.map((leg) => leg.mode)).toEqual(['fly', 'train', 'train', 'fly']);

    const far = resolveTripContext({
      originLabel: 'Seattle, United States',
      originLat: 47.61,
      originLng: -122.33,
      stops: [{ ...stop('mia', 'Miami', 'United States'), lat: 25.76, lng: -80.19 }],
    });
    expect(far.legs[0].mode).toBe('fly');

    const near = resolveTripContext({
      originLabel: 'Seattle, United States',
      originLat: 47.61,
      originLng: -122.33,
      stops: [{ ...stop('pdx', 'Portland', 'United States'), lat: 45.52, lng: -122.68 }],
    });
    expect(near.legs[0].mode).toBe('drive');
  });

  it('does not invent a scope when the home city is missing', () => {
    const context = resolveTripContext({
      originLabel: '',
      stops: [stop('luzern', 'Lucerne', 'Switzerland')],
    });
    expect(context.scope).toBeNull();
    expect(context.legs).toEqual([]);
  });
});
