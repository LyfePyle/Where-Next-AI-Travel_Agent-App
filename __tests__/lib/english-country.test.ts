import { englishPlaceLabel } from '@/lib/english-country';
import { previewSourceFitsStop } from '@/lib/trip-preview';
import { normalizeStop } from '@/lib/trip-stops';

describe('english country names', () => {
  it('shows Slovakia instead of Slovensko', () => {
    expect(englishPlaceLabel('Bratislava, Slovensko')).toBe('Bratislava, Slovakia');
    const stop = normalizeStop(
      {
        id: 'bra',
        destination: 'Bratislava, Slovensko',
        city: 'Bratislava',
        country: 'Slovensko',
        startDate: '2027-09-26',
        endDate: '2027-10-05',
      },
      0
    );
    expect(stop?.country).toBe('Slovakia');
    expect(stop?.destination).toBe('Bratislava, Slovakia');
  });

  it('reads an old Pulau Bali stop as Bali', () => {
    const stop = normalizeStop(
      {
        id: 'bali',
        destination: 'Pulau Bali, Indonesia',
        city: 'Pulau Bali',
        country: 'Indonesia',
        startDate: '2027-05-26',
        endDate: '2027-06-15',
      },
      0
    );
    expect(stop?.city).toBe('Bali');
    expect(stop?.destination).toBe('Bali, Indonesia');
  });

  it('refreshes a preview when the place was corrected', () => {
    expect(
      previewSourceFitsStop(
        {
          destination: 'Vienna Konservatorium Budapest, Magyarország',
          description: 'A music school.',
          highlights: ['Concerts'],
        },
        { city: 'Vienna', country: 'Austria', destination: 'Vienna, Austria' }
      )
    ).toBe(false);
    expect(
      previewSourceFitsStop(
        { destination: 'Vienna, Austria', description: 'Grand cafes and concert halls.' },
        { city: 'Vienna', country: 'Austria', destination: 'Vienna, Austria' }
      )
    ).toBe(true);
    expect(
      previewSourceFitsStop(
        { destination: 'Vienna, Austria' },
        { city: 'Vienna', country: 'Austria', destination: 'Vienna, Austria' }
      )
    ).toBe(false);
  });
});
