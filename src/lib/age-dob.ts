export const UNDERAGE_MESSAGE = 'Sorry, Where Next is for adults 18 and over.';

const ADULT_YEARS = 18;
const MAX_YEARS = 120;

export type CalendarDate = { year: number; month: number; day: number };

export type AgeVerdict =
  | { ok: true }
  | { ok: false; underage: true }
  | { ok: false; underage: false; message: string };

/** Calendar day in the operator's timezone, so a birthday is not shifted by UTC. */
export function calendarDateInTimeZone(
  now: Date,
  timeZone = 'America/Vancouver'
): CalendarDate {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const pick = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return { year: pick('year'), month: pick('month'), day: pick('day') };
}

function wholeNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isInteger(value)) return value;
  if (typeof value === 'string' && /^\d{1,4}$/.test(value)) return Number(value);
  return null;
}

function isAfter(date: CalendarDate, today: CalendarDate): boolean {
  if (date.year !== today.year) return date.year > today.year;
  if (date.month !== today.month) return date.month > today.month;
  return date.day > today.day;
}

function yearsOld(date: CalendarDate, today: CalendarDate): number {
  let age = today.year - date.year;
  if (date.month > today.month || (date.month === today.month && date.day > today.day)) age -= 1;
  return age;
}

/**
 * Decide from a day, month, and year. The result has no date in it.
 * Callers must not log the input.
 */
export function assessDateOfBirth(
  input: { year: unknown; month: unknown; day: unknown },
  today: CalendarDate
): AgeVerdict {
  const year = wholeNumber(input.year);
  const month = wholeNumber(input.month);
  const day = wholeNumber(input.day);
  if (year === null || month === null || day === null) {
    return { ok: false, underage: false, message: 'Enter your date of birth.' };
  }
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1) {
    return { ok: false, underage: false, message: "That date isn't a real calendar day." };
  }

  const utc = new Date(Date.UTC(year, month - 1, day));
  const real =
    utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day;
  if (!real) {
    return { ok: false, underage: false, message: "That date isn't a real calendar day." };
  }

  const date = { year, month, day };
  if (isAfter(date, today)) {
    return { ok: false, underage: false, message: "Date of birth can't be in the future." };
  }

  const age = yearsOld(date, today);
  if (age > MAX_YEARS) {
    return { ok: false, underage: false, message: 'Enter a date of birth from the last 120 years.' };
  }
  if (age < ADULT_YEARS) return { ok: false, underage: true };
  return { ok: true };
}
