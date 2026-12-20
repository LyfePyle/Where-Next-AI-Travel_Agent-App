import { returnMapPoint, routeCaption } from '@/lib/route-caption';

describe('trip route caption', () => {
  it('adds the fly-home city when it is not the last stop', () => {
    expect(routeCaption(['Budapest', 'Bratislava', 'Vienna'], 'Budapest', 'Vienna')).toBe(
      'Budapest → Bratislava → Vienna → Budapest (fly home)'
    );
    expect(routeCaption(['Budapest', 'Bratislava', 'Vienna'], 'Vienna', 'Vienna')).toBe(
      'Budapest → Bratislava → Vienna'
    );
  });

  it('draws the return line back to the first Budapest pin', () => {
    const point = returnMapPoint(
      { city: 'Budapest', country: 'Hungary', lat: null, lng: null },
      [
        { city: 'Budapest', lat: 47.5, lon: 19.04 },
        { city: 'Bratislava', lat: 48.15, lon: 17.11 },
        { city: 'Vienna', lat: 48.21, lon: 16.37 },
      ]
    );
    expect(point).toEqual({ lat: 47.5, lon: 19.04, city: 'Budapest' });
  });
});
