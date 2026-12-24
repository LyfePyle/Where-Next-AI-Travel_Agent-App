import {
  BC_FERRIES_URL,
  blockNeedsBooking,
  bookingIsForStop,
  compactDateSpan,
  dateDriftNote,
  deriveBookingItems,
  isAllowedItemKey,
  isBookableOuting,
  listBookingItems,
  prepChecklist,
  type BookingListItem,
} from '@/lib/booking-items';
import { legWithMode, resolveTripContext } from '@/lib/trip-context';
import type { TripStop } from '@/types/trip';

function swissStop(): TripStop {
  return {
    id: 'stop-0',
    destination: 'Swiss Alps Nature Retreat',
    city: 'Lucerne',
    country: 'Switzerland',
    lat: 47.0502,
    lng: 8.3093,
    startDate: '2027-07-17',
    endDate: '2027-07-20',
    nights: 3,
  };
}

describe('bookable outings', () => {
  it('keeps reserved outings, and leaves hikes, walks, and meals off', () => {
    expect(isBookableOuting('Hike to Mount Pilatus Summit')).toBe(false);
    expect(isBookableOuting('Cable car to Mount Pilatus')).toBe(true);
    expect(isBookableOuting('Swiss cooking class')).toBe(true);
    expect(isBookableOuting('Butchart Gardens')).toBe(true);
    expect(isBookableOuting('Afternoon tea at the Empress')).toBe(true);
    expect(
      blockNeedsBooking({
        title: 'Lunch at the Empress Dining Room',
        description: 'A famous afternoon tea in the dining room.',
      })
    ).toBe(false);
    expect(isBookableOuting('Banff Upper Hot Springs')).toBe(true);
    expect(isBookableOuting('Guided walk through the old town')).toBe(false);
    expect(isBookableOuting('Mount Douglas Park')).toBe(false);
    expect(isBookableOuting('Johnston Canyon hike')).toBe(false);
    expect(isBookableOuting('Pacific Rim stroll')).toBe(false);
    expect(isBookableOuting("Relax at Lake Lucerne's Shores")).toBe(false);
    expect(isBookableOuting('Dinner at Hotel Villa Honegg')).toBe(false);
    expect(isBookableOuting('Traditional Swiss Dinner at Alpenclub')).toBe(false);
    expect(isBookableOuting('Lunch at Mürren Village')).toBe(false);
    expect(isBookableOuting('Morning Walk in Lauterbrunnen Valley')).toBe(false);
    expect(isBookableOuting('Explore the Town of Engelberg')).toBe(false);
    expect(isBookableOuting('Stroll the old town')).toBe(false);
  });

  it('trusts a saved booking tag over the keyword rule', () => {
    expect(blockNeedsBooking({ title: 'Hike to Tunnel Mountain', booking: 'book_ahead' })).toBe(true);
    expect(blockNeedsBooking({ title: 'Cable car to Mount Pilatus', booking: 'free' })).toBe(false);
    expect(blockNeedsBooking({ title: 'Museum visit', booking: 'pay_on_arrival' })).toBe(false);
  });
});

describe('booking rows', () => {
  it('builds a dated stay, flights via the gateway, and a book-ahead outing', () => {
    const rows = deriveBookingItems({
      stops: [swissStop()],
      adults: 2,
      kids: 0,
      origin: 'Vancouver',
      originLat: 49.2827,
      originLng: -123.1207,
      days: [
        {
          id: 'day-1',
          stop_id: 'stop-0',
          day_index: 1,
          date: '2027-07-17',
          blocks: [
            { id: 'rest', title: "Relax at Lake Lucerne's Shores" },
            { id: 'dinner', title: 'Dinner at Hotel Villa Honegg' },
            { id: 'hike', title: 'Hike to Mount Pilatus Summit' },
            { id: 'pilatus', title: 'Cable car to Mount Pilatus', booking: 'book_ahead' },
          ],
        },
      ],
    });

    expect(rows.map((row) => row.kind)).toEqual(['flights', 'train', 'stay', 'train', 'activity', 'insurance']);
    const stay = rows.find((row) => row.kind === 'stay');
    expect(stay?.title).toBe('Stay in Lucerne, Switzerland');
    expect(stay?.subtitle).toContain('3 nights');
    expect(stay?.subtitle).toContain('2 adults');
    expect(stay?.subtitle).toContain('2027');
    expect(stay?.destination).toBe('Lucerne, Switzerland');
    expect(stay?.startDate).toBe('2027-07-17');
    expect(stay?.endDate).toBe('2027-07-20');
    expect(stay?.link).toBe('hotels');
    expect(rows[0].title).toMatch(/Zurich \(ZRH\)/);
    expect(rows[0].link).toBe('flights');
    expect(rows[0].destination).toBe('ZRH');
    expect(rows[0].origin).toBe('YVR');
    expect(rows[0].flightTrip).toBe('roundtrip');
    expect(rows[0].startDate).toBe('2027-07-17');
    expect(rows[0].endDate).toBe('2027-07-20');
    expect(rows[0].subtitle).not.toMatch(/Change this/);
    expect(rows[1].destination).not.toMatch(/park/i);
    const activity = rows.find((row) => row.kind === 'activity');
    expect(activity?.title).toBe('Cable car to Mount Pilatus');
    expect(activity?.itemKey).toBe('activity:day-1:pilatus');
    expect(activity?.link).toBe('tours');
  });

  it('omits the hotel on a local trip and does not treat a blank scope as local', () => {
    const local = deriveBookingItems({
      stops: [
        {
          ...swissStop(),
          id: 'stop-local',
          destination: 'North Vancouver',
          city: 'North Vancouver',
          country: 'Canada',
        },
      ],
      adults: 2,
      kids: 0,
      origin: 'North Vancouver',
      stayLocal: 'in-town',
      days: [],
    });
    expect(local.map((row) => row.kind)).toEqual(['insurance']);
    expect(local.some((row) => row.kind === 'stay')).toBe(false);

    const unknownHome = deriveBookingItems({
      stops: [swissStop()],
      adults: 2,
      kids: 0,
      days: [],
    });
    expect(unknownHome.map((row) => row.kind)).toEqual(['stay', 'insurance']);
  });

  it('books a ferry, a drive as a car rental, and flies only through the gateway airport', () => {
    const island = deriveBookingItems({
      stops: [
        {
          id: 'vic',
          destination: 'Victoria, Canada',
          city: 'Victoria',
          country: 'Canada',
          startDate: '2027-03-20',
          endDate: '2027-03-24',
          nights: 4,
        },
        {
          id: 'tof',
          destination: 'Tofino, Canada',
          city: 'Tofino',
          country: 'Canada',
          startDate: '2027-03-24',
          endDate: '2027-03-27',
          nights: 3,
        },
      ],
      adults: 2,
      kids: 0,
      origin: 'North Vancouver',
      days: [
        {
          id: 'day-vic',
          stop_id: 'vic',
          day_index: 1,
          blocks: [
            { id: 'butchart', title: 'Butchart Gardens' },
            { id: 'douglas', title: 'Mount Douglas Park' },
          ],
        },
        {
          id: 'day-tof',
          stop_id: 'tof',
          day_index: 1,
          blocks: [{ id: 'rim', title: 'Pacific Rim stroll' }],
        },
      ],
    });
    expect(island.map((row) => row.kind)).toEqual(['ferry', 'stay', 'car', 'stay', 'ferry', 'activity', 'insurance']);
    expect(island.find((row) => row.kind === 'car')?.title).toBe('Rent a car');
    expect(island.find((row) => row.kind === 'car')?.link).toBe('cars');
    expect(island.some((row) => row.kind === 'flights')).toBe(false);
    expect(island.filter((row) => row.kind === 'ferry').map((row) => row.title)).toEqual([
      'BC Ferries Tsawwassen→Swartz Bay',
      'Drive to Nanaimo, then BC Ferries Departure Bay→Horseshoe Bay',
    ]);
    expect(island.find((row) => row.kind === 'ferry')?.href).toBe(BC_FERRIES_URL);
    expect(island.find((row) => row.kind === 'ferry')?.link).toBe('ferry');
    expect(island.find((row) => row.kind === 'activity')?.title).toBe('Butchart Gardens');

    const suggested = resolveTripContext({
      originLabel: 'North Vancouver',
      originLat: 49.32,
      originLng: -123.07,
      stops: [
        {
          id: 'banff',
          destination: 'Banff National Park, Canada',
          city: 'Banff National Park',
          country: 'Canada',
          lat: 51.1784,
          lng: -115.5708,
          startDate: '2027-06-12',
          endDate: '2027-06-19',
        },
      ],
    });
    const driven = legWithMode(suggested.legs[0], 'drive');
    const banff = deriveBookingItems({
      stops: [
        {
          id: 'banff',
          destination: 'Banff National Park, Canada',
          city: 'Banff National Park',
          country: 'Canada',
          lat: 51.1784,
          lng: -115.5708,
          startDate: '2027-06-12',
          endDate: '2027-06-19',
          nights: 7,
        },
      ],
      adults: 2,
      kids: 0,
      origin: 'North Vancouver',
      originLat: 49.32,
      originLng: -123.07,
      storedLegs: [driven, suggested.legs[1]],
      days: [
        {
          id: 'day-banff',
          stop_id: 'banff',
          day_index: 1,
          blocks: [
            { id: 'canyon', title: 'Johnston Canyon hike' },
            { id: 'springs', title: 'Banff Upper Hot Springs' },
          ],
        },
      ],
    });
    const flights = banff.filter((row) => row.kind === 'flights');
    expect(banff.some((row) => row.kind === 'stay')).toBe(true);
    expect(banff.find((row) => row.kind === 'stay')?.title).toBe('Stay in Banff, Canada');
    expect(banff.find((row) => row.kind === 'stay')?.destination).toBe('Banff, Canada');
    expect(flights).toHaveLength(1);
    expect(flights[0].title).toMatch(/Calgary \(YYC\)/);
    expect(flights[0].destination).toBe('YVR');
    expect(flights[0].origin).toBe('YYC');
    expect(flights[0].flightTrip).toBe('oneway');
    expect(flights[0].startDate).toBe('2027-06-19');
    expect(flights[0].title).not.toMatch(/National Park/);
    expect(banff.filter((row) => row.kind === 'car')).toHaveLength(0);
    expect(banff.filter((row) => row.kind === 'insurance')).toHaveLength(1);
    expect(banff.find((row) => row.kind === 'activity')?.title).toBe('Banff Upper Hot Springs');
  });

  it('orders the trip and takes the train between short European cities', () => {
    const stops = [
      {
        id: 'bud',
        destination: 'Budapest, Hungary',
        city: 'Budapest',
        country: 'Hungary',
        startDate: '2027-09-17',
        endDate: '2027-09-26',
        lat: 47.5,
        lng: 19.04,
      },
      {
        id: 'bra',
        destination: 'Bratislava, Slovakia',
        city: 'Bratislava',
        country: 'Slovakia',
        startDate: '2027-09-26',
        endDate: '2027-10-05',
        lat: 48.15,
        lng: 17.11,
      },
      {
        id: 'vie',
        destination: 'Vienna, Austria',
        city: 'Vienna',
        country: 'Austria',
        startDate: '2027-10-05',
        endDate: '2027-10-15',
        lat: 48.21,
        lng: 16.37,
      },
    ];
    const context = resolveTripContext({
      originLabel: 'Vancouver, British Columbia, Canada',
      originLat: 49.28,
      originLng: -123.12,
      stops,
    });
    const rows = deriveBookingItems({
      stops,
      adults: 2,
      kids: 0,
      origin: 'Vancouver, British Columbia, Canada',
      originLat: 49.28,
      originLng: -123.12,
      days: [],
    });
    expect(context.legs.map((leg) => leg.mode)).toEqual(['fly', 'train', 'train', 'fly']);
    expect(rows.map((row) => row.kind)).toEqual(['flights', 'stay', 'train', 'stay', 'train', 'stay', 'insurance']);
    const flights = rows.filter((row) => row.kind === 'flights');
    expect(flights).toHaveLength(1);
    expect(flights[0].flightTrip).toBe('openjaw');
    expect(flights[0].origin).toBe('YVR');
    expect(flights[0].destination).toBe('BUD');
    expect(flights[0].returnFrom).toBe('VIE');
    expect(flights[0].startDate).toBe('2027-09-17');
    expect(flights[0].endDate).toBe('2027-10-15');
    expect(flights[0].subtitle).toContain('Vancouver → Budapest (BUD)');
    expect(flights[0].subtitle).toContain('Vienna (VIE) → Vancouver');
    expect(flights.every((row) => row.subtitle.includes('Change this'))).toBe(false);
    expect(rows.filter((row) => row.kind === 'car')).toHaveLength(0);

    const january = deriveBookingItems({
      stops: [
        { ...stops[0], startDate: '2027-01-16', endDate: '2027-01-20' },
        { ...stops[1], startDate: '2027-01-20', endDate: '2027-01-22' },
        { ...stops[2], startDate: '2027-01-22', endDate: '2027-01-26' },
      ],
      adults: 2,
      kids: 0,
      origin: 'Vancouver, British Columbia, Canada',
      originLat: 49.28,
      originLng: -123.12,
      returnFrom: { city: 'Budapest', country: 'Hungary', lat: 47.4979, lng: 19.0402 },
      days: [],
    });
    const januaryFlights = january.filter((row) => row.kind === 'flights');
    expect(januaryFlights).toHaveLength(1);
    expect(januaryFlights[0].flightTrip).toBe('roundtrip');
    expect(januaryFlights[0].origin).toBe('YVR');
    expect(januaryFlights[0].destination).toBe('BUD');
    expect(januaryFlights[0].startDate).toBe('2027-01-16');
    expect(januaryFlights[0].endDate).toBe('2027-01-26');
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
    expect(rows.map((row) => row.kind)).toEqual(['stay', 'insurance', 'custom']);
    expect(rows.filter((row) => row.status === 'booked')).toHaveLength(2);
  });

  it('uses a stable passport key', () => {
    expect(prepChecklist({}).some((item) => item.itemKey === 'prep:passport')).toBe(true);
    expect(isAllowedItemKey('custom:11111111-1111-1111-1111-111111111111')).toBe(true);
    expect(isAllowedItemKey('ferry:home-vic')).toBe(true);
    expect(isAllowedItemKey('flights:banff-home')).toBe(true);
    expect(isAllowedItemKey('ferry:home→vic')).toBe(false);
    expect(isAllowedItemKey('prep:passport')).toBe(true);
    expect(isAllowedItemKey('insurance')).toBe(true);
    expect(isAllowedItemKey('car:home-banff')).toBe(true);
    expect(isAllowedItemKey('train:gate-stop-0')).toBe(true);
    expect(isAllowedItemKey('custom:not-a-uuid')).toBe(false);
  });
});

describe('booked date changes', () => {
  const stay = {
    itemKey: 'stay:bkk',
    kind: 'stay',
    title: 'Stay in Bangkok',
    subtitle: '',
    destination: 'Bangkok',
    startDate: '2027-04-03',
    endDate: '2027-04-09',
    adults: 2,
    link: 'hotels',
    status: 'booked',
    fileName: null,
    signedUrl: null,
    stopId: 'bkk',
  } as BookingListItem;

  it('warns when a booked stay moved, and leaves the booking in place', () => {
    expect(compactDateSpan('2027-04-02', '2027-04-08')).toBe('2–8 Apr');
    expect(
      dateDriftNote(stay, {
        item_key: 'stay:bkk',
        status: 'booked',
        day_label: 'wn:2027-04-02|2027-04-08',
      })
    ).toBe('Booked for 2–8 Apr; plan now says 3–9 Apr. Check with your hotel.');
  });

  it('keeps a stop’s stay and the legs that touch it', () => {
    const flight = { ...stay, kind: 'flights', itemKey: 'flights', stopId: null, legFromId: null, legToId: 'bkk' } as BookingListItem;
    const other = { ...stay, itemKey: 'stay:cnx', stopId: 'cnx' } as BookingListItem;
    expect(bookingIsForStop(stay, 'bkk')).toBe(true);
    expect(bookingIsForStop(flight, 'bkk')).toBe(true);
    expect(bookingIsForStop(other, 'bkk')).toBe(false);
  });
});
