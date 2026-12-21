import { knownAirportCode } from '@/lib/flight-airports';

describe('knownAirportCode', () => {
  it('turns home and stop names into airport codes', () => {
    expect(knownAirportCode('Vancouver, British Columbia, Canada')).toBe('YVR');
    expect(knownAirportCode('Budapest, Hungary')).toBe('BUD');
    expect(knownAirportCode('Vienna, Austria')).toBe('VIE');
    expect(knownAirportCode('Bali')).toBe('DPS');
    expect(knownAirportCode('Gili Air')).toBe('LOP');
    expect(knownAirportCode('Lombok')).toBe('LOP');
    expect(knownAirportCode('Nusa Penida')).toBe('DPS');
    expect(knownAirportCode('Labuan Bajo')).toBe('LBJ');
    expect(knownAirportCode('Izmir')).toBe('ADB');
    expect(knownAirportCode('Selçuk')).toBe('ADB');
    expect(knownAirportCode('YVR')).toBe('YVR');
  });
});
