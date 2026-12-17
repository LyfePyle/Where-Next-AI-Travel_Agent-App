import {
  CITY_LIMIT_MESSAGE,
  MAX_CITY_REFRESHES,
  MAX_SELECTED_CITIES,
  applyPickedToBoard,
  nextCityCalls,
  parsePickedParam,
  pickedToken,
  readCityCalls,
  replaceCardIds,
  stopFromNearby,
} from '@/lib/city-board';
import type { TripStop } from '@/types/trip';

function stop(id: string, city: string, country = 'Thailand'): TripStop {
  return {
    id,
    city,
    country,
    destination: `${city}, ${country}`,
    startDate: '',
    endDate: '',
    order: 0,
  };
}

describe('city board', () => {
  it('replaces only the unselected cards', () => {
    const board = [stop('a', 'Bangkok'), stop('b', 'Ayutthaya'), stop('c', 'Koh Lanta')];
    const next = replaceCardIds(board, ['b'], [stop('d', 'Chiang Mai')]);
    expect(next.map((s) => s.city)).toEqual(['Bangkok', 'Chiang Mai', 'Koh Lanta']);
    expect(next[0]).toBe(board[0]);
    expect(next[2]).toBe(board[2]);
  });

  it('keeps a card when there is no replacement left', () => {
    const board = [stop('a', 'Bangkok'), stop('b', 'Ayutthaya')];
    const next = replaceCardIds(board, ['a', 'b'], [stop('d', 'Pai')]);
    expect(next.map((s) => s.city)).toEqual(['Pai', 'Ayutthaya']);
  });

  it('restores picks from the URL, including a city that was not on the board', () => {
    const board = [stop('a', 'Bangkok'), stop('b', 'Ayutthaya'), stop('c', 'Koh Lanta')];
    const picked = parsePickedParam('Bangkok~Thailand|Koh Lanta~Thailand|Krabi~Thailand');
    const applied = applyPickedToBoard(board, picked);
    expect(applied.board.map((s) => s.city)).toEqual(['Bangkok', 'Ayutthaya', 'Koh Lanta', 'Krabi']);
    expect(applied.selectedIds).toEqual(['a', 'c', applied.board[3].id]);
    expect(pickedToken(applied.board[3])).toBe('Krabi~Thailand');
  });

  it('caps refreshes at five', () => {
    expect(nextCityCalls(4)).toEqual({ allowed: true, count: 5 });
    expect(nextCityCalls(5)).toEqual({ allowed: false, count: 5 });
    expect(readCityCalls(JSON.stringify({ key: 'thailand', n: 9 }), 'thailand')).toBe(
      MAX_CITY_REFRESHES
    );
    expect(readCityCalls(JSON.stringify({ key: 'japan', n: 2 }), 'thailand')).toBe(0);
    expect(CITY_LIMIT_MESSAGE).toMatch(/5/);
    expect(MAX_SELECTED_CITIES).toBe(8);
  });

  it('builds a card with the model reason left to the caller', () => {
    const card = stopFromNearby(
      { name: 'Pai', country: 'Thailand', reason: 'quieter than Phuket' },
      3
    );
    expect(card.city).toBe('Pai');
    expect(card.country).toBe('Thailand');
    expect(card.destination).toBe('Pai, Thailand');
  });
});
