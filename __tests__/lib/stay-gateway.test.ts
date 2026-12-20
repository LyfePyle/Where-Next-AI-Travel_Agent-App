import { staySearchPlace, staySearchTown } from '@/lib/stay-gateway';

describe('stay gateway towns', () => {
  it('searches the town people stay in, not the park name', () => {
    expect(staySearchTown('Banff National Park')).toBe('Banff');
    expect(staySearchTown('Tanjung Puting National Park')).toBe('Kumai');
    expect(staySearchTown('Tangkoko')).toBe('Batu Putih');
    expect(staySearchTown('Banff')).toBe('Banff');
    expect(
      staySearchPlace({
        city: 'Banff National Park',
        country: 'Canada',
        destination: 'Banff National Park, Canada',
      })
    ).toBe('Banff, Canada');
  });
});
