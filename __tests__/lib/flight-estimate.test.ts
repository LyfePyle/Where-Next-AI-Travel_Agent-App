import { flightRouteForTrip, routeFlightsUsd } from '@/lib/flight-estimate';

describe('route flight estimates', () => {
  const origin = 'Vancouver, British Columbia, Canada';
  const indonesia = [
    { destination: 'Lovina, Indonesia' },
    { destination: 'Labuan Bajo, Indonesia' },
  ];
  const budapest = [
    { destination: 'Budapest, Hungary' },
    { destination: 'Vienna, Austria' },
  ];

  it('prices YVR to DPS and LBJ home differently from YVR to BUD', () => {
    expect(flightRouteForTrip({ origin, stops: indonesia })).toEqual({
      home: 'YVR',
      arrive: 'DPS',
      leave: 'LBJ',
    });
    expect(flightRouteForTrip({ origin, stops: budapest })).toEqual({
      home: 'YVR',
      arrive: 'BUD',
      leave: 'VIE',
    });
    const indo = routeFlightsUsd({ origin, stops: indonesia, travelers: 2 });
    const europe = routeFlightsUsd({ origin, stops: budapest, travelers: 2 });
    expect(indo).toBeGreaterThan(0);
    expect(europe).toBeGreaterThan(0);
    expect(indo).not.toBe(europe);
    expect(indo!).toBeGreaterThan(europe!);
  });
});
