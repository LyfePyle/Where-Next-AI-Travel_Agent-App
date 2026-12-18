import { describeRouteChange, moveStopBy } from '@/lib/route-edit';
import type { TripStop } from '@/types/trip';

function stop(id: string, city: string): TripStop {
  return { id, city, destination: `${city}, Country`, startDate: '', endDate: '' };
}

describe('describeRouteChange', () => {
  const before = [stop('a', 'Budapest'), stop('b', 'Bratislava'), stop('c', 'Vienna')];

  it('names the stop that moved', () => {
    const after = [before[0], before[2], before[1]];
    expect(describeRouteChange(before, after)).toBe(
      'Vienna moves to stop 2. Bratislava moves to stop 3. Dates and travel between cities will update.'
    );
  });
});

describe('moveStopBy', () => {
  it('swaps with the next stop', () => {
    const stops = [stop('a', 'Budapest'), stop('b', 'Bratislava'), stop('c', 'Vienna')];
    expect(moveStopBy(stops, 'b', -1).map((item) => item.city)).toEqual([
      'Bratislava',
      'Budapest',
      'Vienna',
    ]);
  });
});
