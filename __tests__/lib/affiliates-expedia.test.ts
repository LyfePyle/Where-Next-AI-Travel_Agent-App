import {
  bookingHotelLink,
  expediaCarLink,
  expediaFlightLink,
  expediaHotelLink,
  expediaTourLink,
  skyscannerFlightLink,
  viatorLink,
} from '@/lib/affiliates';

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
  it('puts the city name in to: (not an IATA code) for Bali and Bangkok', () => {
    const bali = expediaFlightLink(
      'Vancouver',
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
    expect(destParam(bali.url, 'leg1')).toContain('to:Bali');
    expect(destParam(bali.url, 'leg1')).toContain('from:Vancouver');
    expect(destParam(bangkok.url, 'leg1')).toContain('to:Bangkok');
    expect(bali.url).not.toContain('expedia-home');
  });

  it('uses only the city in to: because Expedia leg params are comma-delimited', () => {
    const link = expediaFlightLink(
      'Vancouver',
      'Bali, Indonesia',
      '2026-10-01',
      '2026-10-08',
      2
    );
    expect(destParam(link.url, 'leg1')).toContain('to:Bali');
    expect(destParam(link.url, 'leg1')).not.toContain('Indonesia');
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
    expect(booking.url).toContain('booking.com/search.html');
    expect(destParam(booking.url, 'ss')).toBe('Bali');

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
});
