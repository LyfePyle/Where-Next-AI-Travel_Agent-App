import {
  deriveBookingItems,
  isAllowedItemKey,
  isBookableOuting,
  listBookingItems,
  prepChecklist,
} from '@/lib/booking-items';
import type { TripStop } from '@/types/trip';

function swissStop(): TripStop {
  return {
    id: 'stop-0',
    destination: 'Swiss Alps Nature Retreat',
    city: 'Lucerne',
    country: 'Switzerland',
    startDate: '2027-07-17',
    endDate: '2027-07-20',
    nights: 3,
  };
}

describe('bookable outings', () => {
  it('keeps tours and hikes, and skips meals and free time', () => {
    expect(isBookableOuting('Hike to Mount Pilatus Summit')).toBe(true);
    expect(isBookableOuting('Cable car to Mount Pilatus')).toBe(true);
    expect(isBookableOuting('Swiss cooking class')).toBe(true);
    expect(isBookableOuting('Guided walk through the old town')).toBe(true);
    expect(isBookableOuting("Relax at Lake Lucerne's Shores")).toBe(false);
    expect(isBookableOuting('Dinner at Hotel Villa Honegg')).toBe(false);
    expect(isBookableOuting('Traditional Swiss Dinner at Alpenclub')).toBe(false);
    expect(isBookableOuting('Lunch at Mürren Village')).toBe(false);
    expect(isBookableOuting('Morning Walk in Lauterbrunnen Valley')).toBe(false);
    expect(isBookableOuting('Explore the Town of Engelberg')).toBe(false);
    expect(isBookableOuting('Stroll the old town')).toBe(false);
  });
});

describe('booking rows', () => {
  it('builds a dated stay, flights, and Mount Pilatus, and leaves dinner out', () => {
    const rows = deriveBookingItems({
      stops: [swissStop()],
      adults: 2,
      kids: 0,
      origin: 'Vancouver',
      days: [
        {
          id: 'day-1',
          stop_id: 'stop-0',
          day_index: 1,
          date: '2027-07-17',
          blocks: [
            { id: 'rest', title: "Relax at Lake Lucerne's Shores" },
            { id: 'dinner', title: 'Dinner at Hotel Villa Honegg' },
            { id: 'pilatus', title: 'Hike to Mount Pilatus Summit' },
          ],
        },
      ],
    });

    expect(rows.map((row) => row.kind)).toEqual(['stay', 'flights', 'activity']);
    expect(rows[0].title).toBe('Stay in Lucerne, Switzerland');
    expect(rows[0].subtitle).toContain('3 nights');
    expect(rows[0].subtitle).toContain('2 adults');
    expect(rows[0].subtitle).toContain('2027');
    expect(rows[0].destination).toBe('Lucerne, Switzerland');
    expect(rows[0].startDate).toBe('2027-07-17');
    expect(rows[0].endDate).toBe('2027-07-20');
    expect(rows[0].link).toBe('hotels');
    expect(rows[2].title).toBe('Hike to Mount Pilatus Summit');
    expect(rows[2].itemKey).toBe('activity:day-1:pilatus');
    expect(rows[2].link).toBe('tours');
  });

  it('omits flights on a stay-local trip', () => {
    const rows = deriveBookingItems({
      stops: [swissStop()],
      adults: 2,
      kids: 0,
      stayLocal: 'weekend',
      days: [],
    });
    expect(rows.map((row) => row.kind)).toEqual(['stay']);
  });

  it('keeps a custom row and a booked stay with its file', () => {
    const derived = deriveBookingItems({
      stops: [swissStop()],
      adults: 2,
      kids: 0,
      days: [],
    });
    const rows = listBookingItems(derived, [
      {
        item_key: 'stay:stop-0',
        status: 'booked',
        file_name: 'hotel.pdf',
        signed_url: 'https://example.com/hotel.pdf',
      },
      {
        item_key: 'custom:11111111-1111-1111-1111-111111111111',
        status: 'to_book',
        title: 'Restaurant reservation',
        day_label: 'Day 2',
      },
    ]);
    const stay = rows.find((row) => row.kind === 'stay');
    const custom = rows.find((row) => row.kind === 'custom');
    expect(stay?.status).toBe('booked');
    expect(stay?.fileName).toBe('hotel.pdf');
    expect(custom?.title).toBe('Restaurant reservation');
    expect(custom?.subtitle).toBe('Day 2');
    expect(custom?.itemKey).toBe('custom:11111111-1111-1111-1111-111111111111');
  });

  it('does not count Before you go prep items as bookings', () => {
    const derived = deriveBookingItems({
      stops: [swissStop()],
      adults: 2,
      kids: 0,
      days: [],
    });
    const rows = listBookingItems(derived, [
      { item_key: 'prep:passport', status: 'done' },
      { item_key: 'prep:insurance', status: 'done' },
      { item_key: 'stay:stop-0', status: 'booked' },
      {
        item_key: 'custom:11111111-1111-1111-1111-111111111111',
        status: 'booked',
        title: 'Restaurant reservation',
      },
    ]);
    expect(rows.some((row) => row.itemKey.startsWith('prep:'))).toBe(false);
    expect(rows.map((row) => row.kind)).toEqual(['stay', 'flights', 'custom']);
    expect(rows.filter((row) => row.status === 'booked')).toHaveLength(2);
  });

  it('uses a stable passport key', () => {
    expect(prepChecklist({}).some((item) => item.itemKey === 'prep:passport')).toBe(true);
    expect(isAllowedItemKey('custom:11111111-1111-1111-1111-111111111111')).toBe(true);
    expect(isAllowedItemKey('prep:passport')).toBe(true);
    expect(isAllowedItemKey('custom:not-a-uuid')).toBe(false);
  });
});
