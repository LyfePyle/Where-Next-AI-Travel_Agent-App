import { stopsFromSearchParams } from '@/types/trip';
import { normalizePrefs, TripPrefsSchema } from '@/lib/trip-prefs';

describe('suggestion stop names', () => {
  it('cleans Bali Island on the stop and leaves other island names whole', () => {
    const bali = stopsFromSearchParams(
      new URLSearchParams({
        destination: 'Bali Island, Indonesia',
        startDate: '2027-04-01',
        endDate: '2027-04-21',
      })
    );
    expect(bali[0]?.destination).toBe('Bali, Indonesia');

    for (const name of [
      'Vancouver Island, British Columbia, Canada',
      'Prince Edward Island',
      'Easter Island, Chile',
    ]) {
      const stops = stopsFromSearchParams(new URLSearchParams({ destination: name }));
      expect(stops[0]?.destination).toBe(name);
    }
  });

  it('cleans Bali Island when suggestions prefs are normalized', () => {
    const prefs = normalizePrefs(
      TripPrefsSchema.parse({
        from: 'Vancouver',
        destination: 'Bali Island, Indonesia',
        stops: [{ destination: 'Bali Island, Indonesia' }],
        adults: 2,
        kids: 0,
      })
    );
    expect(prefs.destination).toBe('Bali, Indonesia');
    expect(prefs.stops?.[0]?.destination).toBe('Bali, Indonesia');
  });
});
