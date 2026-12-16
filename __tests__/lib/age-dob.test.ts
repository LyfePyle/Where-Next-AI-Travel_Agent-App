import { assessDateOfBirth, calendarDateInTimeZone } from '@/lib/age-dob';

const today = { year: 2026, month: 12, day: 15 };

describe('date of birth age check', () => {
  it('accepts someone who turns 18 today and rejects the day before', () => {
    const adult = assessDateOfBirth({ year: 2008, month: 12, day: 15 }, today);
    const younger = assessDateOfBirth({ year: 2008, month: 12, day: 16 }, today);
    expect(adult).toEqual({ ok: true });
    expect(younger).toEqual({ ok: false, underage: true });
    expect(JSON.stringify(adult)).not.toContain('2008');
    expect(JSON.stringify(younger)).not.toContain('2008');
  });

  it('rejects impossible, future, and over-120 dates without echoing them', () => {
    const leap = assessDateOfBirth({ year: 2000, month: 2, day: 30 }, today);
    const future = assessDateOfBirth({ year: 2027, month: 1, day: 1 }, today);
    const ancient = assessDateOfBirth({ year: 1905, month: 12, day: 15 }, today);
    const oldest = assessDateOfBirth({ year: 1906, month: 12, day: 15 }, today);

    expect(leap).toEqual({ ok: false, underage: false, message: "That date isn't a real calendar day." });
    expect(future).toEqual({ ok: false, underage: false, message: "Date of birth can't be in the future." });
    expect(ancient).toEqual({
      ok: false,
      underage: false,
      message: 'Enter a date of birth from the last 120 years.',
    });
    expect(oldest).toEqual({ ok: true });
    expect(JSON.stringify(leap)).not.toContain('30');
    expect(JSON.stringify(future)).not.toContain('2027');
  });

  it('asks for a date when the fields are empty', () => {
    expect(assessDateOfBirth({ year: '', month: '1', day: '1' }, today)).toEqual({
      ok: false,
      underage: false,
      message: 'Enter your date of birth.',
    });
  });

  it('reads the calendar day in Vancouver', () => {
    const evening = new Date('2026-12-16T03:30:00.000Z');
    expect(calendarDateInTimeZone(evening, 'America/Vancouver')).toEqual({
      year: 2026,
      month: 12,
      day: 15,
    });
  });
});
