/**
 * Shared date-range labels and URL params for the plan form, trip hub, and suggestions.
 * Flexible trips store a month (or months) plus a length, and never invent exact dates.
 */

import { nightsBetween } from '@/lib/trip-stops';

export type FlexibleLength = 'weekend' | 'week' | 'two-weeks' | 'custom';

export type AppliedDates = {
  startDate: string;
  endDate: string;
  flexibleMonths: string[];
  flexibleLength: FlexibleLength | null;
  nights: number | null;
};

const PRESET_NIGHTS: Record<Exclude<FlexibleLength, 'custom'>, number> = {
  weekend: 2,
  week: 7,
  'two-weeks': 14,
};

export function nightsForLength(length: FlexibleLength, customNights: number): number {
  if (length === 'custom') {
    const n = Math.round(customNights);
    if (!Number.isFinite(n)) return 1;
    return Math.min(60, Math.max(1, n));
  }
  return PRESET_NIGHTS[length];
}

export function inferFlexibleLength(nights: number, raw: string | null | undefined): FlexibleLength {
  if (raw === 'weekend' || raw === 'week' || raw === 'two-weeks' || raw === 'custom') return raw;
  if (nights === 2) return 'weekend';
  if (nights === 7) return 'week';
  if (nights === 14) return 'two-weeks';
  return 'custom';
}

export function isYearMonth(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function parseFlexibleMonths(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(',')) {
    const ym = part.trim();
    if (!isYearMonth(ym) || seen.has(ym)) continue;
    seen.add(ym);
    out.push(ym);
    if (out.length >= 12) break;
  }
  return out;
}

export function monthName(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, (m || 1) - 1, 1).toLocaleDateString('en-US', { month: 'long' });
}

export function upcomingMonths(from: Date = new Date(), count = 12): { value: string; label: string; year: string }[] {
  const start = new Date(from.getFullYear(), from.getMonth(), 1);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
    const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return {
      value,
      label: d.toLocaleDateString('en-US', { month: 'short' }),
      year: String(d.getFullYear()),
    };
  });
}

export function formatRangeDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function formatRangeTrigger(start: string, end: string): string {
  const nights = nightsBetween(start, end);
  return `${formatRangeDay(start)} – ${formatRangeDay(end)} · ${nights} night${nights === 1 ? '' : 's'}`;
}

export function flexibleSummary(
  months: string[],
  nights: number,
  length?: FlexibleLength | null
): string {
  const names = months.filter(isYearMonth).map(monthName);
  const when = names.length ? ` in ${names.join(', ')}` : '';
  const kind = length ?? inferFlexibleLength(nights, null);
  if (kind === 'weekend') return `A weekend${when}`;
  if (kind === 'week') return `1 week${when}`;
  if (kind === 'two-weeks') return `2 weeks${when}`;
  const n = Math.max(1, Math.round(nights) || 1);
  return `${n} night${n === 1 ? '' : 's'}${when}`;
}

export function dateFieldLabel(value: {
  startDate?: string;
  endDate?: string;
  flexibleMonths?: string[];
  flexibleLength?: FlexibleLength | null;
  nights?: number | null;
}): string {
  if (value.startDate && value.endDate) return formatRangeTrigger(value.startDate, value.endDate);
  if (value.flexibleMonths?.length && value.nights && value.nights > 0) {
    return flexibleSummary(value.flexibleMonths, value.nights, value.flexibleLength);
  }
  return '';
}

export function appendDateSearchParams(
  params: URLSearchParams,
  dates: {
    startDate: string;
    endDate: string;
    flexibleMonths: string[];
    flexibleLength: FlexibleLength | null;
    nights: number | null;
  }
): void {
  if (dates.flexibleMonths.length && dates.nights && dates.nights > 0) {
    params.set('dateMode', 'flexible');
    params.set('flexibleMonths', dates.flexibleMonths.join(','));
    if (dates.flexibleLength) params.set('flexibleLength', dates.flexibleLength);
    params.set('tripDuration', String(dates.nights));
    return;
  }
  if (dates.startDate) params.set('startDate', dates.startDate);
  if (dates.endDate) params.set('endDate', dates.endDate);
  if (dates.startDate && dates.endDate) {
    const nights =
      dates.nights && dates.nights > 0 ? dates.nights : nightsBetween(dates.startDate, dates.endDate);
    if (nights > 0) params.set('tripDuration', String(nights));
  }
}

export function aiDateLine(input: {
  startDate?: string | null;
  endDate?: string | null;
  tripDuration?: number | null;
  dateMode?: string | null;
  flexibleMonths?: string[] | null;
  flexibleLength?: FlexibleLength | string | null;
}): string {
  const months = (input.flexibleMonths ?? []).filter(isYearMonth);
  if (input.dateMode === 'flexible' && months.length) {
    const nights = input.tripDuration && input.tripDuration > 0 ? input.tripDuration : 7;
    const length = inferFlexibleLength(nights, input.flexibleLength);
    const label = flexibleSummary(months, nights, length);
    return `Dates: flexible — ${label}. No exact travel dates. Plan about ${nights} nights.`;
  }
  if (input.startDate && input.endDate) {
    return `Dates: ${input.startDate} to ${input.endDate} (${input.tripDuration ?? ''} days)`;
  }
  return `Duration: ${input.tripDuration ?? 7} days`;
}

export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDate(iso: string): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return undefined;
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (Number.isNaN(date.getTime())) return undefined;
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return undefined;
  return date;
}

export function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Month the calendar should show when the picker opens. */
export function initialCalendarMonth(
  startDate: string | undefined,
  flexibleMonths: string[] | undefined,
  now: Date = new Date()
): Date {
  const exact = startDate ? parseIsoDate(startDate) : undefined;
  if (exact) return new Date(exact.getFullYear(), exact.getMonth(), 1);
  const first = [...(flexibleMonths ?? [])].filter(isYearMonth).sort()[0];
  if (first) {
    const [year, month] = first.split('-').map(Number);
    return new Date(year, month - 1, 1);
  }
  return new Date(now.getFullYear(), now.getMonth(), 1);
}
