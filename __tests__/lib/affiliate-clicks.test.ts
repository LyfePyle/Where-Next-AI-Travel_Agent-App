import { clipClickText, toItemType } from '@/lib/affiliate-clicks';
import { buildAffiliateRedirectUrl } from '@/lib/payments';

describe('affiliate click logging', () => {
  it('keeps insurance clicks instead of dropping them', () => {
    expect(toItemType('insurance')).toBe('insurance');
    expect(toItemType('flights')).toBe('flight');
  });

  it('puts trip type and page on the book redirect', () => {
    const href = buildAffiliateRedirectUrl('hotels', {
      destination: 'Seattle',
      tripType: 'stay-local',
      page: '/my-trip/abc',
    });
    const url = new URL(href, 'http://localhost');
    expect(url.pathname).toBe('/api/affiliate/redirect');
    expect(url.searchParams.get('tripType')).toBe('stay-local');
    expect(url.searchParams.get('page')).toBe('/my-trip/abc');
    expect(url.searchParams.get('destination')).toBe('Seattle');
  });

  it('trims an empty page to nothing', () => {
    expect(clipClickText('  /plan-trip  ', 200)).toBe('/plan-trip');
    expect(clipClickText('   ', 20)).toBeNull();
  });
});
