import {
  checkoutChipDate,
  generationDayCount,
  itineraryDaysForStop,
  keptDayIndexLimit,
  lastStopNeedsDepartureDay,
  nightChipIsoDates,
  nightsLabel,
  tripDayNumberById,
} from '@/lib/trip-day-count';
import type { TripStop } from '@/types/trip';

function stop(partial: Partial<TripStop> & { id: string }): TripStop {
  return {
    destination: partial.destination ?? partial.id,
    startDate: partial.startDate ?? '',
    endDate: partial.endDate ?? '',
    ...partial,
  };
}

describe('itinerary day count', () => {
  it('counts the checkout morning only on the last stop', () => {
    expect(itineraryDaysForStop(4, false)).toBe(4);
    expect(itineraryDaysForStop(3, true)).toBe(4);
    expect(itineraryDaysForStop(1, true)).toBe(2);
  });

  it('drops a leftover checkout morning when that stop is no longer last', () => {
    expect(keptDayIndexLimit(1, true)).toBe(2);
    expect(keptDayIndexLimit(1, false)).toBe(1);
    expect(keptDayIndexLimit(2, false)).toBe(2);
    expect(keptDayIndexLimit(0, false)).toBe(0);
  });

  it('keeps a one-day regenerate at one day even on the last stop', () => {
    expect(generationDayCount({ nights: 7, isLastStop: true, dayCount: 1 })).toBe(1);
    expect(generationDayCount({ nights: 7, isLastStop: true, departureDayOnly: true })).toBe(1);
    expect(generationDayCount({ nights: 7, isLastStop: true })).toBe(8);
  });
});

describe('night chips and checkout', () => {
  it('ends the night chips the day before the hub checkout date', () => {
    const victoria = {
      startDate: '2027-03-20',
      endDate: '2027-03-24',
      nights: 4,
    };
    expect(nightChipIsoDates(victoria)).toEqual([
      '2027-03-20',
      '2027-03-21',
      '2027-03-22',
      '2027-03-23',
    ]);
    expect(checkoutChipDate(victoria)).toBe('2027-03-24');
  });

  it('says 1 night', () => {
    expect(nightsLabel(1)).toBe('1 night');
    expect(nightsLabel(0)).toBe('0 nights');
    expect(nightsLabel(8)).toBe('8 nights');
  });
});

describe('one day count for the whole trip', () => {
  it('numbers days across stops and leaves each stop index alone', () => {
    const numbers = tripDayNumberById(
      [{ id: 'vic' }, { id: 'tof' }],
      [
        { id: 'v1', stop_id: 'vic', day_index: 1 },
        { id: 'v2', stop_id: 'vic', day_index: 2 },
        { id: 't1', stop_id: 'tof', day_index: 1 },
      ]
    );
    expect(numbers.get('v1')).toBe(1);
    expect(numbers.get('v2')).toBe(2);
    expect(numbers.get('t1')).toBe(3);
  });
});

describe('plan your last day', () => {
  const last = stop({
    id: 'home',
    startDate: '2026-12-12',
    endDate: '2026-12-13',
    nights: 1,
  });

  it('asks for the checkout morning when the plan stops the night before', () => {
    expect(
      lastStopNeedsDepartureDay(
        [last],
        [{ id: 'd1', stop_id: 'home', day_index: 1, date: '2026-12-12' }]
      )
    ).toBe(true);
  });

  it('stays quiet once the checkout date is already planned', () => {
    expect(
      lastStopNeedsDepartureDay(
        [last],
        [
          { id: 'd1', stop_id: 'home', day_index: 1, date: '2026-12-12' },
          { id: 'd2', stop_id: 'home', day_index: 2, date: '2026-12-13' },
        ]
      )
    ).toBe(false);
  });

  it('does not invent a plan for a stop that has no days yet', () => {
    expect(lastStopNeedsDepartureDay([last], [])).toBe(false);
  });
});
