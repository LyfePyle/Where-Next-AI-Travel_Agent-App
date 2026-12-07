import {
  aiDateLine,
  appendDateSearchParams,
  flexibleSummary,
  formatRangeTrigger,
  initialCalendarMonth,
} from '@/lib/date-range';
import { parsePlanTripSearchParams } from '@/lib/plan-trip-params';

describe('date range picker values', () => {
  it('formats a two-week range the way the field shows it', () => {
    expect(formatRangeTrigger('2027-01-23', '2027-02-06')).toBe(
      'Sat, Jan 23 – Sat, Feb 6 · 14 nights'
    );
  });

  it('describes a flexible week in a month', () => {
    expect(flexibleSummary(['2027-01'], 7, 'week')).toBe('1 week in January');
  });

  it('stores flexible dates as a month and length, without a start or end', () => {
    const params = new URLSearchParams();
    appendDateSearchParams(params, {
      startDate: '',
      endDate: '',
      flexibleMonths: ['2027-01'],
      flexibleLength: 'week',
      nights: 7,
    });
    expect(params.get('startDate')).toBeNull();
    expect(params.get('endDate')).toBeNull();
    expect(params.get('dateMode')).toBe('flexible');
    expect(params.get('flexibleMonths')).toBe('2027-01');
    expect(params.get('flexibleLength')).toBe('week');
    expect(params.get('tripDuration')).toBe('7');
  });

  it('does not invent exact dates when a flexible plan link is reopened', () => {
    const params = new URLSearchParams(
      'dateMode=flexible&flexibleMonths=2027-01&flexibleLength=week&tripDuration=7'
    );
    const prefill = parsePlanTripSearchParams(params, [], new Date('2026-12-06T12:00:00Z'));
    expect(prefill.startDate).toBeUndefined();
    expect(prefill.endDate).toBeUndefined();
    expect(prefill.flexibleMonths).toEqual(['2027-01']);
    expect(prefill.flexibleNights).toBe(7);
    expect(prefill.flexibleLength).toBe('week');
  });

  it('opens on the chosen start month, the flexible month, or the current month', () => {
    const now = new Date(2026, 11, 6);
    expect(initialCalendarMonth('2027-01-23', ['2027-07'], now)).toEqual(new Date(2027, 0, 1));
    expect(initialCalendarMonth('', ['2027-08', '2027-01'], now)).toEqual(new Date(2027, 0, 1));
    expect(initialCalendarMonth('', [], now)).toEqual(new Date(2026, 11, 1));
  });

  it('tells the model the month and length, not a made-up calendar', () => {
    const line = aiDateLine({
      dateMode: 'flexible',
      flexibleMonths: ['2027-01'],
      flexibleLength: 'week',
      tripDuration: 7,
    });
    expect(line).toContain('1 week in January');
    expect(line).toContain('No exact travel dates');
    expect(line).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });
});
