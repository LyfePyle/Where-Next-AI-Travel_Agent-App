import {
  bookingHotelLink,
  carlaRentalLink,
  expediaCarLink,
  expediaFlightLink,
  expediaHotelLink,
  expediaOpenJawFlightLink,
  expediaTourLink,
  skyscannerFlightLink,
  viatorLink,
  worldNomadsLink,
} from '@/lib/affiliates';
import { cjTrackedClick } from '@/lib/cj';

/** CJ wraps the expedia.ca page in ?url=. Tests assert on that inner page. */
function expediaPage(url: string): URL {
  const outer = new URL(url);
  if (outer.hostname === 'www.jdoqocy.com') {
    const inner = outer.searchParams.get('url');
    if (!inner) throw new Error('CJ link missing url');
    return new URL(inner);
  }
  return outer;
}

function destParam(url: string, key: string): string | null {
  return expediaPage(url).searchParams.get(key);
}

describe('expediaHotelLink', () => {
  it('puts Bali in Expedia Hotel-Search destination (not the homepage shortlink)', () => {
    const link = expediaHotelLink('Bali', '2026-10-01', '2026-10-08', 2);
    const url = expediaPage(link.url);
    expect(url.hostname).toBe('www.expedia.ca');
    expect(url.pathname).toBe('/Hotel-Search');
    expect(url.pathname).not.toBe('/Hotels-Search');
    expect(destParam(link.url, 'destination')).toBe('Bali');
    expect(destParam(link.url, 'startDate')).toBe('2026-10-01');
    expect(destParam(link.url, 'endDate')).toBe('2026-10-08');
    expect(link.url).not.toContain('expedia-home');
  });

  it('URL-encodes a comma-separated stop name', () => {
    const link = expediaHotelLink('Bali, Indonesia', '2026-11-04', '2026-11-12');
    expect(destParam(link.url, 'destination')).toBe('Bali, Indonesia');
    expect(link.url).toMatch(/destination=Bali/);
  });

  it('is not Bali-specific — Bangkok uses the same destination query', () => {
    const link = expediaHotelLink('Bangkok', '2026-12-01', '2026-12-06', 2);
    expect(destParam(link.url, 'destination')).toBe('Bangkok');
    expect(expediaPage(link.url).pathname).toBe('/Hotel-Search');
  });

  it('wraps the expedia.ca search in the CJ click URL when the publisher id is set', () => {
    const prev = process.env.NEXT_PUBLIC_CJ_PID;
    process.env.NEXT_PUBLIC_CJ_PID = '101760865';
    try {
      const link = expediaHotelLink('Lisbon', '2027-07-16', '2027-07-24', 2);
      const target =
        'https://www.expedia.ca/Hotel-Search?destination=Lisbon&startDate=2027-07-16&endDate=2027-07-24&rooms=1&adults=2';
      expect(link.url).toBe(
        `https://www.jdoqocy.com/click-101760865-13859169?url=${encodeURIComponent(target)}`
      );
      expect(link.url).toContain('url=');
    } finally {
      if (prev === undefined) delete process.env.NEXT_PUBLIC_CJ_PID;
      else process.env.NEXT_PUBLIC_CJ_PID = prev;
    }
  });
});

describe('expediaFlightLink', () => {
  it('puts IATA codes in from: and to: so Expedia cannot swap in a nearby airport', () => {
    const bali = expediaFlightLink(
      'Vancouver, British Columbia, Canada',
      'Bali',
      '2026-10-01',
      '2026-10-08',
      2
    );
    const bangkok = expediaFlightLink(
      'Vancouver',
      'Bangkok',
      '2026-12-01',
      '2026-12-06',
      2
    );
    expect(expediaPage(bali.url).pathname).toBe('/Flights-Search');
    expect(expediaPage(bali.url).hostname).toBe('www.expedia.ca');
    expect(destParam(bali.url, 'trip')).toBe('roundtrip');
    expect(destParam(bali.url, 'leg1')).toContain('to:DPS');
    expect(destParam(bali.url, 'leg1')).toContain('from:YVR');
    expect(destParam(bali.url, 'leg2')).toContain('from:DPS');
    expect(destParam(bali.url, 'leg2')).toContain('to:YVR');
    expect(destParam(bali.url, 'leg2')).toContain('departure:2026-10-08');
    expect(destParam(bangkok.url, 'leg1')).toContain('to:BKK');
    expect(bali.url).not.toContain('expedia-home');
    expect(bali.url).not.toContain('Nanaimo');
    expect(bali.url).not.toContain('YCD');
  });

  it('sends Expedia the main airport when the place uses a city code', () => {
    const osaka = expediaFlightLink('YVR', 'OSA', '2027-06-01', '2027-06-08', 2);
    const reykjavik = expediaFlightLink('YVR', 'REK', '2027-06-01', '2027-06-08', 2);
    const tokyo = expediaFlightLink('YVR', 'TYO', '2027-06-01', '2027-06-08', 2);
    expect(destParam(osaka.url, 'leg1')).toContain('to:KIX');
    expect(destParam(osaka.url, 'leg2')).toContain('from:KIX');
    expect(destParam(reykjavik.url, 'leg1')).toContain('to:KEF');
    expect(destParam(reykjavik.url, 'leg2')).toContain('from:KEF');
    expect(destParam(tokyo.url, 'leg1')).toContain('to:NRT');
    expect(osaka.url).not.toContain('to:OSA');
    expect(reykjavik.url).not.toContain('to:REK');
  });

  it('uses a plain dated search when the place has no airport code', () => {
    const link = expediaFlightLink('Vancouver', 'A town with no airport', '2027-06-01', '2027-06-08', 2);
    expect(expediaPage(link.url).pathname).toBe('/Flights-Search');
    expect(destParam(link.url, 'starDate')).toBe('2027-06-01');
    expect(destParam(link.url, 'endDate')).toBe('2027-06-08');
    expect(link.url).not.toContain('A town with no airport');
    expect(destParam(link.url, 'leg1')).toBeNull();
  });

  it('keeps a one-way as one-way when the return date is missing or the same day', () => {
    const hop = expediaFlightLink('LOP', 'LBJ', '2027-06-13', '2027-06-13', 2);
    expect(destParam(hop.url, 'trip')).toBe('oneway');
    expect(destParam(hop.url, 'leg1')).toContain('from:LOP');
    expect(destParam(hop.url, 'leg1')).toContain('to:LBJ');
    expect(destParam(hop.url, 'leg2')).toBeNull();
  });

  it('builds an open-jaw search with both legs and the real return date', () => {
    const link = expediaOpenJawFlightLink('YVR', 'BUD', 'VIE', '2027-09-17', '2027-10-15', 2);
    expect(destParam(link.url, 'trip')).toBe('multi');
    expect(destParam(link.url, 'leg1')).toBe('from:YVR,to:BUD,departure:2027-09-17TANYT');
    expect(destParam(link.url, 'leg2')).toBe('from:VIE,to:YVR,departure:2027-10-15TANYT');
    expect(destParam(link.url, 'passengers')).toContain('adults:2');
  });
});

describe('expediaTourLink / expediaCarLink', () => {
  it('passes the stop name as location / locn', () => {
    expect(destParam(expediaTourLink('Bali').url, 'location')).toBe('Bali');
    expect(destParam(expediaCarLink('Bangkok', '2026-12-01', '2026-12-06').url, 'locn')).toBe(
      'Bangkok'
    );
  });
});

describe('other partners are unchanged', () => {
  it('Booking.com still uses ss=, Viator still uses searchResults?text=, Skyscanner still uses path slugs', () => {
    const booking = bookingHotelLink('Bali', '2026-10-01', '2026-10-08', 2);
    expect(booking.url).toContain('https://www.jdoqocy.com/click-101760865-15734754?url=');
    expect(destParam(booking.url, 'ss')).toBe('Bali');
    expect(new URL(decodeURIComponent(new URL(booking.url).searchParams.get('url') || '')).pathname).toBe(
      '/searchresults.html'
    );

    const viator = viatorLink('Bali');
    expect(viator.url).toContain('viator.com/searchResults/all');
    expect(destParam(viator.url, 'text')).toBe('Bali');

    const sky = skyscannerFlightLink(
      'Vancouver',
      'Bangkok',
      '2026-12-01',
      '2026-12-06',
      2
    );
    expect(sky.url).toContain('skyscanner.net/transport/flights/vancouver/bangkok/');
  });

  it('wraps a dated Booking.com search and leaves dates off when they are missing', () => {
    const dated = bookingHotelLink('Budapest, Hungary', '2027-09-17', '2027-09-26', 2, 0);
    const outer = new URL(dated.url);
    expect(`${outer.origin}${outer.pathname}`).toBe('https://www.jdoqocy.com/click-101760865-15734754');
    expect(destParam(dated.url, 'ss')).toBe('Budapest, Hungary');
    expect(destParam(dated.url, 'checkin')).toBe('2027-09-17');
    expect(destParam(dated.url, 'checkout')).toBe('2027-09-26');
    expect(destParam(dated.url, 'group_adults')).toBe('2');
    expect(destParam(dated.url, 'group_children')).toBe('0');
    expect(destParam(dated.url, 'no_rooms')).toBeNull();

    const cityOnly = bookingHotelLink('Budapest, Hungary', '', '', 2, 0);
    expect(destParam(cityOnly.url, 'ss')).toBe('Budapest, Hungary');
    expect(destParam(cityOnly.url, 'checkin')).toBeNull();
    expect(destParam(cityOnly.url, 'checkout')).toBeNull();
  });

  it('sends World Nomads and Carla to their click URLs with no deep-link url', () => {
    const insurance = new URL(worldNomadsLink('Budapest', '2027-09-17', '2027-09-26').url);
    expect(`${insurance.origin}${insurance.pathname}`).toBe('https://www.jdoqocy.com/click-101760865-15736546');
    expect(insurance.searchParams.get('url')).toBeNull();

    const car = new URL(carlaRentalLink().url);
    expect(`${car.origin}${car.pathname}`).toBe('https://www.jdoqocy.com/click-101760865-17094338');
    expect(car.searchParams.get('url')).toBeNull();

    const tracked = new URL(cjTrackedClick(insurance.toString(), 'cb1dae68-31c1-4f12-9826-c6cbfc86d298'));
    expect(tracked.searchParams.get('sid')).toBe('cb1dae68-31c1-4f12-9826-c6cbfc86d298');
    expect(tracked.searchParams.get('url')).toBeNull();
  });
});
