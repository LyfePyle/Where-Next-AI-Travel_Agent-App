import {
  distinctSavedTitle,
  findExactSavedDuplicate,
  isExactSavedDuplicate,
} from '@/lib/saved-trip-duplicate';
import type { TripStop } from '@/types/trip';

function stop(city: string, startDate: string, endDate: string): TripStop {
  return {
    id: city,
    destination: `${city}, Switzerland`,
    city,
    country: 'Switzerland',
    startDate,
    endDate,
  };
}

const april = {
  id: 'april',
  title: 'Lucerne Trip',
  destination: 'Engelberg → Lauterbrunnen → Fiesch',
  start_date: '2027-04-03',
  end_date: '2027-04-16',
  stops: [
    stop('Engelberg', '2027-04-03', '2027-04-08'),
    stop('Lauterbrunnen', '2027-04-08', '2027-04-12'),
    stop('Fiesch', '2027-04-12', '2027-04-16'),
  ],
};

describe('saved trip duplicates', () => {
  it('does not treat the same title as a duplicate', () => {
    expect(
      isExactSavedDuplicate(april, {
        title: 'Lucerne Trip',
        destination: 'Gimmelwald → Appenzell',
        startDate: '2027-06-01',
        endDate: '2027-06-10',
        stops: [stop('Gimmelwald', '2027-06-01', '2027-06-05'), stop('Appenzell', '2027-06-05', '2027-06-10')],
      })
    ).toBe(false);
  });

  it('lets the same stops save on different dates', () => {
    expect(
      isExactSavedDuplicate(april, {
        title: 'Switzerland Trip',
        destination: april.destination,
        startDate: '2027-06-03',
        endDate: '2027-06-16',
        stops: [
          stop('Engelberg', '2027-06-03', '2027-06-08'),
          stop('Lauterbrunnen', '2027-06-08', '2027-06-12'),
          stop('Fiesch', '2027-06-12', '2027-06-16'),
        ],
      })
    ).toBe(false);
  });

  it('lets the same single destination save on different dates', () => {
    expect(
      isExactSavedDuplicate(
        {
          id: 'bali-1',
          title: 'Bali Trip',
          destination: 'Bali, Indonesia',
          start_date: '2027-04-01',
          end_date: '2027-04-21',
          stops: [{ destination: 'Bali, Indonesia', startDate: '2027-04-01', endDate: '2027-04-21' }],
        },
        {
          title: 'Bali Trip',
          destination: 'Bali, Indonesia',
          startDate: '2027-06-01',
          endDate: '2027-06-21',
          stops: [
            {
              id: 'stop-0',
              destination: 'Bali, Indonesia',
              startDate: '2027-06-01',
              endDate: '2027-06-21',
            },
          ],
        }
      )
    ).toBe(false);
  });

  it('finds an exact duplicate of the same stops and dates', () => {
    const hit = findExactSavedDuplicate([april], {
      title: 'Lucerne Trip',
      destination: april.destination,
      startDate: '2027-04-03',
      endDate: '2027-04-16',
      stops: april.stops as TripStop[],
    });
    expect(hit?.id).toBe('april');
  });

  it('makes a taken title distinct with the month, then a number', () => {
    expect(distinctSavedTitle('Bali Trip', ['Bali Trip'], '2027-06-01')).toBe('Bali Trip (Jun 2027)');
    expect(distinctSavedTitle('Bali Trip', ['Bali Trip', 'Bali Trip (Jun 2027)'], '2027-06-01')).toBe(
      'Bali Trip (Jun 2027) 2'
    );
  });
});
