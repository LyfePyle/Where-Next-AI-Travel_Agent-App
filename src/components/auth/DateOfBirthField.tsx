'use client';

import { UNDERAGE_MESSAGE } from '@/lib/age-dob';

export type DobValue = { day: string; month: string; year: string };

export const EMPTY_DOB: DobValue = { day: '', month: '', year: '' };

const MONTHS: Array<[string, string]> = [
  ['1', 'Jan'],
  ['2', 'Feb'],
  ['3', 'Mar'],
  ['4', 'Apr'],
  ['5', 'May'],
  ['6', 'Jun'],
  ['7', 'Jul'],
  ['8', 'Aug'],
  ['9', 'Sep'],
  ['10', 'Oct'],
  ['11', 'Nov'],
  ['12', 'Dec'],
];

export function DateOfBirthField({
  value,
  onChange,
}: {
  value: DobValue;
  onChange: (next: DobValue) => void;
}) {
  const thisYear = new Date().getFullYear();
  const years: number[] = [];
  for (let year = thisYear; year >= thisYear - 120; year -= 1) years.push(year);

  return (
    <fieldset>
      <legend className="mb-2 block text-sm font-medium text-subtle">Date of birth</legend>
      <div className="grid grid-cols-3 gap-2">
        <select
          aria-label="Day"
          name="bday-day"
          autoComplete="bday-day"
          required
          value={value.day}
          onChange={(event) => onChange({ ...value, day: event.target.value })}
          className="wn-input min-w-0"
        >
          <option value="">Day</option>
          {Array.from({ length: 31 }, (_, index) => String(index + 1)).map((day) => (
            <option key={day} value={day}>
              {day}
            </option>
          ))}
        </select>
        <select
          aria-label="Month"
          name="bday-month"
          autoComplete="bday-month"
          required
          value={value.month}
          onChange={(event) => onChange({ ...value, month: event.target.value })}
          className="wn-input min-w-0"
        >
          <option value="">Month</option>
          {MONTHS.map(([month, label]) => (
            <option key={month} value={month}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="Year"
          name="bday-year"
          autoComplete="bday-year"
          required
          value={value.year}
          onChange={(event) => onChange({ ...value, year: event.target.value })}
          className="wn-input min-w-0"
        >
          <option value="">Year</option>
          {years.map((year) => (
            <option key={year} value={String(year)}>
              {year}
            </option>
          ))}
        </select>
      </div>
    </fieldset>
  );
}

export function UnderageNotice() {
  return (
    <div className="wn-card">
      <p className="text-base text-ink">{UNDERAGE_MESSAGE}</p>
    </div>
  );
}
