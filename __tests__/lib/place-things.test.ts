import {
  citySuggestionLimitMessage,
  NEW_CITY_SUGGESTION_CAP,
  parseThingDetails,
  parseThingSuggestions,
  placeThingKey,
  scheduleIsStale,
  type ThingDayLink,
} from '@/lib/place-things';

describe('place things', () => {
  it('builds one cache key per city and country', () => {
    expect(placeThingKey('  Budapest ', 'Hungary')).toBe('budapest|hungary');
    expect(placeThingKey('Tofino', 'Canada')).toBe('tofino|canada');
  });

  it('keeps the first 8 suggestions and ignores blank titles', () => {
    const raw = {
      items: [
        { title: '  Parliament  ', why: 'River views.', book_ahead: true },
        { title: '   ', why: 'skip' },
        { title: 'Baths', book_ahead: 'yes' },
        ...Array.from({ length: 8 }, (_, index) => ({ title: `Extra ${index}` })),
      ],
    };
    const items = parseThingSuggestions(raw);
    expect(items).toHaveLength(8);
    expect(items[0]).toEqual({
      title: 'Parliament',
      why: 'River views.',
      book_ahead: true,
    });
    expect(items[1].book_ahead).toBe(false);
    expect(items.some((item) => item.title.startsWith('Extra 6'))).toBe(false);
  });

  it('reads plan details once and drops empty fields', () => {
    expect(
      parseThingDetails({
        best_time: 'Morning',
        duration: '2 hours',
        cost: '$20',
        book_ahead: true,
        tips: 'Book the timed ticket.',
      })
    ).toEqual({
      best_time: 'Morning',
      duration: '2 hours',
      cost: '$20',
      book_ahead: true,
      tips: 'Book the timed ticket.',
    });
    expect(parseThingDetails({ best_time: '  ' })).toBeNull();
    expect(parseThingDetails(null)).toBeNull();
  });

  it('drops a day link when the block, day, or stop is gone', () => {
    const days: ThingDayLink[] = [
      { id: 'day-1', stop_id: 'stop-a', blockIds: new Set(['block-1']) },
    ];
    const stops = new Set(['stop-a']);
    const linked = {
      stop_id: 'stop-a',
      block_id: 'block-1',
      itinerary_day_id: 'day-1',
      day_index: 2,
      time_of_day: 'afternoon',
    };
    expect(scheduleIsStale(linked, stops, days)).toBe(false);
    expect(scheduleIsStale({ ...linked, block_id: 'missing' }, stops, days)).toBe(true);
    expect(scheduleIsStale({ ...linked, itinerary_day_id: 'gone' }, stops, days)).toBe(true);
    expect(scheduleIsStale({ ...linked, stop_id: 'removed' }, stops, days)).toBe(true);
    expect(
      scheduleIsStale(
        { stop_id: 'stop-a', block_id: null, itinerary_day_id: null, day_index: null, time_of_day: null },
        stops,
        days
      )
    ).toBe(false);
  });

  it('states the daily cap in plain language', () => {
    expect(NEW_CITY_SUGGESTION_CAP).toBe(10);
    expect(citySuggestionLimitMessage()).toBe(
      "You've reached today's limit of 10 new cities. You can still add your own items."
    );
  });
});
