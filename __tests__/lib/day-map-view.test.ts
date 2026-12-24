import {
  blockPinFitsStop,
  cityPinForDay,
  dayIdAfterScroll,
  dayIdNearestMap,
  dayMapCamera,
  dayMapSpanKm,
  dayPinFitsStop,
} from '@/lib/day-map-view';
import type { TripStop } from '@/types/trip';

const oaxaca = { lat: 17.0605, lng: -96.7254 };
const mercado = { lat: 17.0589, lng: -96.7267 };
const casa = { lat: 17.0653, lng: -96.7249 };
const hierve = { lat: 16.8678, lng: -96.2682 };
const puerto = { lat: 15.8693331, lng: -97.0726428 };
const tlacolula = { lat: 16.955778, lng: -96.4757598 };
const sanAgustinillo = { lat: 15.6661137, lng: -96.5446368 };
const day8Market = { lat: 16.9543088, lng: -96.4785439 };
const day12Termita = { lat: 15.6654872, lng: -96.544712 };
const day12Beach = { lat: 15.663, lng: -96.554 };
const day13Mazunte = { lat: 15.664, lng: -96.553 };
const day15Posada = { lat: 15.6636, lng: -96.5544 };
const oaxacaMercado = { lat: 17.0589356, lng: -96.7266807 };

function stop(partial: Partial<TripStop> & { id: string; destination: string }): TripStop {
  return {
    startDate: '2027-01-23',
    endDate: '2027-01-27',
    ...partial,
  };
}

describe('day map view', () => {
  it('keeps a tapped day when scrolling would otherwise show Day 1', () => {
    expect(
      dayIdAfterScroll({
        lockedDayId: 'day-2',
        visibleDayId: 'day-1',
        currentDayId: 'day-2',
      })
    ).toBe('day-2');
  });

  it('picks the day sitting just under the map', () => {
    expect(
      dayIdNearestMap(
        [
          { id: 'day-1', top: 40, bottom: 180 },
          { id: 'day-2', top: 250, bottom: 520 },
          { id: 'day-3', top: 540, bottom: 800 },
        ],
        230
      )
    ).toBe('day-2');
  });

  it('follows the day on screen after the person scrolls', () => {
    expect(
      dayIdAfterScroll({
        lockedDayId: null,
        visibleDayId: 'day-9',
        currentDayId: 'day-2',
      })
    ).toBe('day-9');
  });

  it('centres a day with no stop match on nothing, not the first stop', () => {
    const stops = [
      stop({
        id: 'stop-0',
        destination: 'Oaxaca City, Mexico',
        city: 'Oaxaca City',
        lat: oaxaca.lat,
        lng: oaxaca.lng,
      }),
      stop({
        id: 'stop-1',
        destination: 'Puerto Escondido, Mexico',
        city: 'Puerto Escondido',
        lat: puerto.lat,
        lng: puerto.lng,
      }),
    ];

    expect(cityPinForDay(stops, 'missing').cityPin).toBeNull();
    expect(cityPinForDay(stops, 'stop-1').cityPin).toMatchObject({
      city: 'Puerto Escondido',
      lat: puerto.lat,
      lon: puerto.lng,
    });
  });

  it('treats a pin far from its own stop as missing, and keeps a day trip', () => {
    expect(blockPinFitsStop(puerto, oaxaca)).toBe(false);
    expect(blockPinFitsStop(hierve, tlacolula)).toBe(true);
    expect(blockPinFitsStop(mercado, oaxaca)).toBe(true);
  });

  it('keeps day 8 Hierve el Agua and days 12-15 beach pins', () => {
    expect(dayPinFitsStop(hierve, 1, [day8Market, hierve], tlacolula, [oaxaca, puerto, sanAgustinillo])).toBe(true);
    expect(dayPinFitsStop(day8Market, 0, [day8Market, hierve], tlacolula, [oaxaca, puerto, sanAgustinillo])).toBe(true);
    expect(dayPinFitsStop(day12Termita, 0, [day12Termita, day12Beach], sanAgustinillo, [oaxaca, tlacolula, puerto])).toBe(true);
    expect(dayPinFitsStop(day13Mazunte, 0, [day13Mazunte], sanAgustinillo, [oaxaca, tlacolula, puerto])).toBe(true);
    expect(dayPinFitsStop({ lat: 15.6669341, lng: -96.548288 }, 0, [{ lat: 15.6669341, lng: -96.548288 }], sanAgustinillo, [oaxaca, tlacolula, puerto])).toBe(true);
    expect(dayPinFitsStop(day15Posada, 0, [day15Posada], sanAgustinillo, [oaxaca, tlacolula, puerto])).toBe(true);
    expect(dayPinFitsStop(day12Beach, 0, [day12Beach, day13Mazunte], puerto, [oaxaca, tlacolula, sanAgustinillo])).toBe(true);
  });

  it('drops an Oaxaca pin on a Puerto Escondido day', () => {
    expect(
      dayPinFitsStop(oaxacaMercado, 0, [oaxacaMercado], puerto, [oaxaca, tlacolula, sanAgustinillo])
    ).toBe(false);
  });

  it('keeps a far cluster past 100 km unless it sits near another stop', () => {
    const remoteA = { lat: 16.2, lng: -95.4 };
    const remoteB = { lat: 16.25, lng: -95.42 };
    expect(blockPinFitsStop(remoteA, puerto)).toBe(false);
    expect(dayPinFitsStop(remoteA, 0, [remoteA, remoteB], puerto, [oaxaca, tlacolula, sanAgustinillo])).toBe(true);
    expect(dayPinFitsStop(oaxacaMercado, 0, [oaxacaMercado, mercado], puerto, [oaxaca, tlacolula, sanAgustinillo])).toBe(false);
  });

  it('keeps two pins about 1 km apart at street zoom', () => {
    expect(dayMapSpanKm([mercado, casa])).toBeLessThan(1.2);
    expect(dayMapCamera([mercado, casa])).toEqual({ kind: 'fit', maxZoom: 15 });
    expect(dayMapCamera([mercado])).toMatchObject({ kind: 'street', zoom: 15 });
  });

  it('fits pins about 3 km apart so both stay on the map', () => {
    expect(
      dayMapCamera([
        { lat: -8.1593111, lng: 115.0256024 },
        { lat: -8.1493987, lng: 115.0495642 },
      ])
    ).toEqual({ kind: 'fit', maxZoom: 15 });
  });

  it('zooms out only when the day trip pins are far apart', () => {
    expect(dayMapCamera([
      { lat: 16.9543, lng: -96.4785 },
      hierve,
    ])).toEqual({ kind: 'fit', maxZoom: 12 });
  });
});
