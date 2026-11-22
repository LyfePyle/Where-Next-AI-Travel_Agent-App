import { daysUntilTrip, formatTripDate, parseTripDate } from '@/lib/trip-stops';

describe('parseTripDate', () => {
  it('keeps a date-only string on the entered calendar day', () => {
    const date = parseTripDate('2026-12-04');
    expect(date.getTime()).toBe(new Date('2026-12-04T12:00:00').getTime());
    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(11);
    expect(date.getDate()).toBe(4);
  });

  it('formats 4 Dec, not the previous day', () => {
    expect(
      formatTripDate('2026-12-04', { day: 'numeric', month: 'short', year: 'numeric' })
    ).toBe('4 Dec 2026');
    expect(
      formatTripDate('2026-12-22', { day: 'numeric', month: 'short', year: 'numeric' })
    ).toBe('22 Dec 2026');
  });

  it('counts calendar days from local noon, not UTC midnight', () => {
    const now = new Date(2026, 9, 28, 19, 0, 0);
    expect(daysUntilTrip('2026-12-04', now)).toBe(37);
  });
});
