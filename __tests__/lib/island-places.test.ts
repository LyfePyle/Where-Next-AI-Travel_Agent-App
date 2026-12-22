import { airportForLabel, applyIslandStopFixes, islandHop } from '@/lib/island-places';
import { deriveBookingItems } from '@/lib/booking-items';
import { flightsForPartyUsd } from '@/lib/hotel-budget-note';
import { breakdownWithEstimates } from '@/lib/trip-budget';
import { resolveTripContext } from '@/lib/trip-context';
import type { TripStop } from '@/types/trip';

function stop(id: string, city: string, country = 'Indonesia', extra: Partial<TripStop> = {}): TripStop {
  return {
    id,
    city,
    country,
    destination: `${city}, ${country}`,
    startDate: '2027-05-01',
    endDate: '2027-05-05',
    ...extra,
  };
}

describe('island hops', () => {
  const stops = [
    stop('lovina', 'Buleleng'),
    stop('bali', 'Pulau Bali'),
    stop('ubud', 'Ubud'),
    stop('lembongan', 'Nusa Lembongan'),
    stop('penida', 'Nusa Penida'),
    stop('gili', 'Gili Air'),
    stop('bajo', 'Labuan Bajo', 'Indonesia', { lat: 1.2, lng: 124.5 }),
  ];

  it('turns regencies into towns, drops the whole island, and pins Labuan Bajo on Flores', () => {
    const fixed = applyIslandStopFixes(stops);
    expect(fixed.map((item) => item.city)).toEqual([
      'Lovina',
      'Ubud',
      'Nusa Lembongan',
      'Nusa Penida',
      'Gili Air',
      'Labuan Bajo',
    ]);
    const bajo = fixed.find((item) => item.city === 'Labuan Bajo');
    const gili = fixed.find((item) => item.city === 'Gili Air');
    expect(bajo?.lat).toBeCloseTo(-8.5, 1);
    expect(bajo?.lng).toBeCloseTo(119.89, 1);
    expect(gili?.lat).toBeCloseTo(-8.36, 1);
    expect(gili?.lng).toBeCloseTo(116.08, 1);
  });

  it('uses a fast boat between nearby islands and a flight to Labuan Bajo', () => {
    const fixed = applyIslandStopFixes(stops);
    const context = resolveTripContext({
      originLabel: 'Vancouver, Canada',
      originLat: 49.28,
      originLng: -123.12,
      stops: fixed,
    });
    expect(context.legs.map((leg) => [leg.fromLabel.split(',')[0], leg.toLabel.split(',')[0], leg.mode])).toEqual([
      ['Vancouver', 'Lovina', 'fly'],
      ['Lovina', 'Ubud', 'drive'],
      ['Ubud', 'Nusa Lembongan', 'ferry'],
      ['Nusa Lembongan', 'Nusa Penida', 'ferry'],
      ['Nusa Penida', 'Gili Air', 'ferry'],
      ['Gili Air', 'Bangsal', 'ferry'],
      ['Lombok', 'Labuan Bajo', 'fly'],
      ['Labuan Bajo', 'Vancouver', 'fly'],
    ]);
    expect(context.legs[0].gateway).toBe('DPS');
    expect(context.legs[6].note).toContain('LOP→LBJ');
    expect(context.legs.some((leg) => /DPS/.test(leg.note) && /LBJ|LOP/.test(leg.note) && /Denpasar/.test(`${leg.fromLabel} ${leg.toLabel}`))).toBe(false);
    expect(airportForLabel('Gili Air')?.code).toBe('LOP');
  });

  it('does not book a car or name Buleleng as the airport', () => {
    const fixed = applyIslandStopFixes(stops);
    const items = deriveBookingItems({
      stops: fixed,
      days: [],
      adults: 2,
      kids: 0,
      origin: 'Vancouver, Canada',
      originLat: 49.28,
      originLng: -123.12,
    });
    const titles = items.map((item) => item.title);
    expect(titles.some((title) => /buleleng/i.test(title))).toBe(false);
    expect(titles.some((title) => title === 'Rent a car' && /lembongan|penida|gili/i.test(items.find((item) => item.title === title)?.subtitle ?? ''))).toBe(false);
    expect(titles.some((title) => /fast boat/i.test(title))).toBe(true);
    expect(titles.some((title) => title.includes('Denpasar (DPS)'))).toBe(true);
    expect(titles.some((title) => title.includes('Labuan Bajo (LBJ)'))).toBe(true);
    const flights = items.filter((item) => item.kind === 'flights');
    expect(flights.some((item) => item.flightTrip === 'openjaw' && item.origin === 'YVR' && item.destination === 'DPS' && item.returnFrom === 'LBJ')).toBe(true);
    expect(flights.some((item) => item.flightTrip === 'oneway' && item.origin === 'LOP' && item.destination === 'LBJ' && item.asiaRegional)).toBe(true);
    expect(flights.some((item) => item.origin === 'LOP' && item.destination === 'DPS')).toBe(false);
    expect(flights.some((item) => item.origin === 'DPS' && item.destination === 'LBJ')).toBe(false);
    expect(items.filter((item) => item.kind === 'ferry').every((item) => !item.href)).toBe(true);
    expect(items.find((item) => item.kind === 'ferry' && /fast boat/i.test(item.title))?.link).toBe('tours');
  });

  it('uses the hotel estimate in the breakdown instead of 30 percent', () => {
    const rows = breakdownWithEstimates(3000, { hotel: 3435, flights: 1200 });
    expect(rows.hotel).toBe(3435);
    expect(rows.flights).toBe(1200);
    expect(rows.hotel).not.toBe(900);
  });

  it('keeps a short mainland drive', () => {
    expect(islandHop('Ubud, Indonesia', 'Lovina, Indonesia')).toBeNull();
  });

  it('flies home from Denpasar after a boat off Nusa Penida', () => {
    const hops = [
      stop('seminyak', 'Seminyak', 'Indonesia', {
        nights: 5,
        startDate: '2027-04-01',
        endDate: '2027-04-06',
        lat: -8.6913,
        lng: 115.168,
      }),
      stop('penida', 'Nusa Penida', 'Indonesia', {
        nights: 5,
        startDate: '2027-04-16',
        endDate: '2027-04-21',
        lat: -8.727,
        lng: 115.544,
      }),
    ];
    const context = resolveTripContext({
      originLabel: 'Vancouver, Canada',
      originLat: 49.28,
      originLng: -123.12,
      stops: hops,
    });
    expect(context.legs.map((leg) => [leg.fromLabel.split(',')[0], leg.toLabel.split(',')[0], leg.mode])).toEqual([
      ['Vancouver', 'Seminyak', 'fly'],
      ['Seminyak', 'Nusa Penida', 'ferry'],
      ['Nusa Penida', 'Sanur', 'ferry'],
      ['Denpasar', 'Vancouver', 'fly'],
    ]);
    const items = deriveBookingItems({
      stops: hops,
      days: [],
      adults: 2,
      kids: 0,
      origin: 'Vancouver, Canada',
      originLat: 49.28,
      originLng: -123.12,
    });
    expect(items[0].kind).toBe('flights');
    expect(items[0].subtitle).toContain('Vancouver ⇄ Denpasar (DPS)');
    expect(items.some((item) => item.title === 'Private driver / transfer')).toBe(false);
    expect(items.some((item) => item.kind === 'ferry' && /Sanur/.test(item.title) && item.link === 'tours')).toBe(true);
  });

  it('does not fly Nusa Penida to Ubud when both ends are DPS', () => {
    expect(islandHop('Nusa Penida, Indonesia', 'Ubud, Indonesia')).toEqual({
      mode: 'ferry',
      note: 'Fast boat to Sanur, then drive',
    });
    const hops = [
      stop('penida', 'Nusa Penida', 'Indonesia', {
        nights: 4,
        startDate: '2027-06-05',
        endDate: '2027-06-09',
      }),
      stop('ubud', 'Ubud', 'Indonesia', {
        nights: 4,
        startDate: '2027-06-09',
        endDate: '2027-06-13',
      }),
    ];
    const flown = resolveTripContext({
      originLabel: 'Vancouver, Canada',
      originLat: 49.28,
      originLng: -123.12,
      stops: hops,
      storedLegs: [
        {
          id: 'penida→ubud',
          fromLabel: 'Nusa Penida, Indonesia',
          toLabel: 'Ubud, Indonesia',
          mode: 'fly',
          gateway: 'DPS',
          gatewayName: 'Denpasar',
          note: 'Fly into Denpasar (DPS)',
          source: 'user',
          suggestedMode: 'ferry',
          suggestedNote: 'Fast boat to Sanur, then drive',
          suggestedGateway: null,
          suggestedGatewayName: null,
        },
      ],
    });
    const hop = flown.legs.find((leg) => leg.fromLabel.startsWith('Nusa Penida'));
    expect(hop?.mode).toBe('ferry');
    expect(hop?.gateway).toBeNull();
    const items = deriveBookingItems({
      stops: hops,
      days: [],
      adults: 2,
      kids: 0,
      origin: 'Vancouver, Canada',
      originLat: 49.28,
      originLng: -123.12,
      storedLegs: [
        {
          id: 'penida→ubud',
          fromLabel: 'Nusa Penida, Indonesia',
          toLabel: 'Ubud, Indonesia',
          mode: 'fly',
          gateway: 'DPS',
          gatewayName: 'Denpasar',
          note: 'Fly into Denpasar (DPS)',
          source: 'user',
          suggestedMode: 'ferry',
          suggestedNote: 'Fast boat to Sanur, then drive',
          suggestedGateway: null,
          suggestedGatewayName: null,
        },
      ],
    });
    expect(items.some((item) => item.kind === 'flights' && item.origin === 'DPS' && item.destination === 'DPS')).toBe(
      false
    );
    expect(items.some((item) => item.kind === 'ferry' && /Penida/.test(item.subtitle + item.title))).toBe(true);
  });

  it('gives a removed stop its nights to the next town and keeps the end date', () => {
    const dated = [
      stop('lovina', 'Lovina', 'Indonesia', { nights: 4, startDate: '2027-05-20', endDate: '2027-05-24' }),
      stop('bali', 'Pulau Bali', 'Indonesia', { nights: 4, startDate: '2027-05-24', endDate: '2027-05-28' }),
      stop('ubud', 'Ubud', 'Indonesia', { nights: 4, startDate: '2027-05-28', endDate: '2027-06-01' }),
      stop('lembongan', 'Nusa Lembongan', 'Indonesia', { nights: 4, startDate: '2027-06-01', endDate: '2027-06-05' }),
      stop('penida', 'Nusa Penida', 'Indonesia', { nights: 4, startDate: '2027-06-05', endDate: '2027-06-09' }),
      stop('gili', 'Gili Air', 'Indonesia', { nights: 4, startDate: '2027-06-09', endDate: '2027-06-13' }),
      stop('bajo', 'Labuan Bajo', 'Indonesia', { nights: 3, startDate: '2027-06-13', endDate: '2027-06-16' }),
    ];
    const fixed = applyIslandStopFixes(dated);
    const ubud = fixed.find((item) => item.city === 'Ubud');
    expect(ubud?.nights).toBe(8);
    expect(ubud?.startDate).toBe('2027-05-24');
    expect(ubud?.endDate).toBe('2027-06-01');
    expect(fixed[fixed.length - 1].endDate).toBe('2027-06-16');
    expect(fixed.reduce((sum, item) => sum + (item.nights ?? 0), 0)).toBe(27);
  });

  it('keeps a one-stop island trip instead of blanking it', () => {
    const kept = applyIslandStopFixes([stop('bali', 'Pulau Bali')]);
    expect(kept).toHaveLength(1);
    expect(kept[0].city).toBe('Bali');
    expect(kept[0].destination).toBe('Bali, Indonesia');
  });

  it('keeps Pulau Weh as its full name', () => {
    const fixed = applyIslandStopFixes([stop('weh', 'Pulau Weh')]);
    expect(fixed[0].city).toBe('Pulau Weh');
    expect(fixed[0].destination).toBe('Pulau Weh, Indonesia');
  });

  it('turns the per-person flight band into a total for both travelers', () => {
    const total = flightsForPartyUsd({ flightBand: { min: 800, max: 1200 } }, 2);
    expect(total).toBe(2000);
  });
});
