/**
 * Travelpayouts partner links.
 * Marker and trs come from env. Brand campaign_id and p are fixed:
 * Airalo 541/8310, Klook 137/4110, Aviasales 100/4114.
 */

import { geocodeCity } from '@/lib/geocode-city';
import { loadFlightableCities, pickFlightableCode } from '@/lib/nearest-airport';
import { countriesDiffer } from '@/lib/stay-local';

/** Used when a flight row has no origin. Matches the affiliate redirect default. */
export const DEFAULT_FLIGHT_ORIGIN = 'Vancouver';

export const TRAVELPAYOUTS_BRANDS = {
  airalo: { campaignId: '541', p: '8310' },
  klook: { campaignId: '137', p: '4110' },
  aviasales: { campaignId: '100', p: '4114' },
} as const;

export type TravelpayoutsBrand = keyof typeof TRAVELPAYOUTS_BRANDS;

export interface TrackedPartnerLink {
  partner: string;
  label: string;
  url: string;
  emoji: string;
  type: 'flights' | 'tours' | 'esim';
  sublabel?: string;
}

export function travelpayoutsEnabled(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_TP_MARKER?.trim() && process.env.NEXT_PUBLIC_TP_TRS?.trim());
}

/** https://tp.media/r?campaign_id&marker&p&trs&u */
export function travelpayoutsUrl(brand: TravelpayoutsBrand, target: string): string | null {
  const marker = process.env.NEXT_PUBLIC_TP_MARKER?.trim() ?? '';
  const trs = process.env.NEXT_PUBLIC_TP_TRS?.trim() ?? '';
  const page = target.trim();
  if (!marker || !trs || !page) return null;
  const { campaignId, p } = TRAVELPAYOUTS_BRANDS[brand];
  const url = new URL('https://tp.media/r');
  url.searchParams.set('campaign_id', campaignId);
  url.searchParams.set('marker', marker);
  url.searchParams.set('p', p);
  url.searchParams.set('trs', trs);
  url.searchParams.set('u', page);
  return url.toString();
}

export function placeCity(place: string): string {
  return place.split(',')[0]?.trim() ?? '';
}

/** "Lucerne, Switzerland" → "Switzerland". A bare country name is returned as-is. */
export function placeCountry(place: string): string {
  const parts = place.split(',');
  if (parts.length < 2) return place.trim();
  return parts.slice(1).join(',').trim();
}

/** Skip an eSIM on a stay-local trip that never leaves the home country. */
export function showTravelEsim(options: {
  stayLocal?: unknown;
  originCountry?: string | null;
  destinationCountry?: string | null;
}): boolean {
  const destination = options.destinationCountry?.trim() ?? '';
  if (!destination) return false;
  if (!options.stayLocal) return true;
  if (!options.originCountry?.trim()) return false;
  return countriesDiffer(options.originCountry, destination);
}

export function airaloCountryUrl(country: string): string {
  const slug = country
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!slug) return 'https://www.airalo.com/';
  return `https://www.airalo.com/${slug}-esim`;
}

export function airaloLink(country: string): TrackedPartnerLink | null {
  const name = country.trim();
  if (!name) return null;
  const url = travelpayoutsUrl('airalo', airaloCountryUrl(name));
  if (!url) return null;
  return {
    type: 'esim',
    partner: 'Airalo',
    label: `Get an eSIM for ${name}`,
    sublabel: 'via Airalo',
    emoji: '📶',
    url,
  };
}

export function klookSearchUrl(place: string): string {
  const query = placeCity(place);
  const url = new URL('https://www.klook.com/search/result/');
  url.searchParams.set('query', query);
  url.searchParams.set('search_scope', 'main_search');
  url.searchParams.set('sort', 'most_relevant');
  url.searchParams.set('tab_key', '0');
  url.searchParams.set('start', '1');
  return url.toString();
}

export function klookLink(place: string): TrackedPartnerLink | null {
  const city = placeCity(place);
  if (!city) return null;
  const url = travelpayoutsUrl('klook', klookSearchUrl(city));
  if (!url) return null;
  return {
    type: 'tours',
    partner: 'Klook',
    label: `Tours in ${city}`,
    sublabel: 'via Klook',
    emoji: '🎭',
    url,
  };
}

let isoByName: Map<string, string> | null = null;

export function countryNameToIso(name: string): string | null {
  const key = name.trim().toLowerCase();
  if (!key) return null;
  if (/^[a-z]{2}$/.test(key)) return key === 'uk' ? 'GB' : key.toUpperCase();
  if (!isoByName) {
    isoByName = new Map();
    const display = new Intl.DisplayNames(['en'], { type: 'region' });
    // Later obsolete codes reuse the same English name: FX after FR, UK after GB.
    const obsolete = new Set([
      'AN', 'BU', 'CS', 'DD', 'DY', 'FX', 'HV', 'NH', 'RH', 'SU', 'TP', 'UK', 'VD', 'YD', 'YU', 'ZR',
    ]);
    for (let i = 65; i <= 90; i += 1) {
      for (let j = 65; j <= 90; j += 1) {
        const code = String.fromCharCode(i) + String.fromCharCode(j);
        if (obsolete.has(code)) continue;
        const label = display.of(code);
        if (!label || label.toUpperCase() === code) continue;
        isoByName.set(label.toLowerCase(), code);
      }
    }
    isoByName.set('uk', 'GB');
    isoByName.set('usa', 'US');
    isoByName.set('united states of america', 'US');
    isoByName.set('turkey', 'TR');
    isoByName.set('czechia', 'CZ');
  }
  return isoByName.get(key) ?? null;
}

function ddmm(iso: string | undefined): string | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  return `${iso.slice(8, 10)}${iso.slice(5, 7)}`;
}

/** Aviasales path code. Both ends are 3-letter airport city codes, never a country. */
export function aviasalesParams(input: {
  originCode?: string | null;
  destinationCode?: string | null;
  departDate?: string;
  returnDate?: string;
  adults?: number;
}): { params: string; dated: boolean } | null {
  const origin = input.originCode?.trim().toUpperCase() ?? '';
  const dest = input.destinationCode?.trim().toUpperCase() ?? '';
  if (!/^[A-Z]{3}$/.test(origin)) return null;
  if (!/^[A-Z]{3}$/.test(dest)) return null;
  const adults = Math.min(9, Math.max(1, Math.round(input.adults || 1)));
  const depart = ddmm(input.departDate);
  const ret = ddmm(input.returnDate);
  if (depart && ret && ret !== depart) {
    return { params: `${origin}${depart}${dest}${ret}${adults}`, dated: true };
  }
  if (depart) return { params: `${origin}${depart}${dest}${adults}`, dated: true };
  return { params: `${origin}${dest}${adults}`, dated: false };
}

/**
 * Open-jaw Aviasales code. YVR→BUD on 17 Sep and VIE→YVR on 15 Oct, 2 adults:
 * YVR1709BUD-VIE1510YVR2. Repeating middle airports collapse; a final airport
 * that matches the first is dropped.
 */
export function aviasalesOpenJawParams(input: {
  homeCode?: string | null;
  arriveCode?: string | null;
  leaveCode?: string | null;
  departDate?: string;
  returnDate?: string;
  adults?: number;
}): { params: string; dated: boolean } | null {
  const home = input.homeCode?.trim().toUpperCase() ?? '';
  const arrive = input.arriveCode?.trim().toUpperCase() ?? '';
  const leave = input.leaveCode?.trim().toUpperCase() ?? '';
  if (!/^[A-Z]{3}$/.test(home) || !/^[A-Z]{3}$/.test(arrive) || !/^[A-Z]{3}$/.test(leave)) {
    return null;
  }
  const adults = Math.min(9, Math.max(1, Math.round(input.adults || 1)));
  const depart = ddmm(input.departDate);
  const back = ddmm(input.returnDate);
  if (!depart || !back) return null;
  const route =
    arrive === leave
      ? `${home}${depart}${arrive}${back}${home}`
      : `${home}${depart}${arrive}-${leave}${back}${home}`;
  return { params: `${route}${adults}`, dated: true };
}

export function aviasalesTargetUrl(built: { params: string; dated: boolean }): string {
  return built.dated
    ? `https://www.aviasales.com/search/${built.params}`
    : `https://www.aviasales.com/?params=${built.params}`;
}

const airportCache = new Map<string, string | null>();

/** Commercial airport city code for a place, or null when none is close enough. */
export async function nearestFlightableCode(place: string, country?: string): Promise<string | null> {
  const city = placeCity(place);
  if (!city) return null;
  if (/^[A-Z]{3}$/.test(city)) return city;
  const hinted = (country?.trim() || placeCountry(place)).trim();
  const key = `${foldAirportKey(city)}|${foldAirportKey(hinted)}`;
  if (airportCache.has(key)) return airportCache.get(key) ?? null;
  try {
    const cities = await loadFlightableCities();
    if (cities.length === 0) return null;
    let pick = pickFlightableCode(city, countryNameToIso(hinted), cities, null);
    if (pick.needsCoords) {
      const coords = await geocodeCity(city, hinted || undefined);
      pick = pickFlightableCode(
        city,
        countryNameToIso(hinted),
        cities,
        coords ? { lat: coords.lat, lon: coords.lon } : null
      );
    }
    airportCache.set(key, pick.code);
    return pick.code;
  } catch {
    return null;
  }
}

function foldAirportKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export async function aviasalesTrackedLink(
  input: {
    origin: string;
    destination: string;
    country?: string;
    startDate?: string;
    endDate?: string;
    adults?: number;
    leaveFrom?: string;
    flightTrip?: string;
  },
  lookup: (place: string, country?: string) => Promise<string | null> = nearestFlightableCode
): Promise<TrackedPartnerLink | null> {
  const originCode = await lookup(input.origin || DEFAULT_FLIGHT_ORIGIN);
  const destinationCode = await lookup(input.destination, input.country);
  const leaveFrom = input.leaveFrom?.trim() ?? '';
  const leaveCode = leaveFrom ? await lookup(leaveFrom) : null;
  const openJaw =
    Boolean(leaveCode) &&
    Boolean(destinationCode) &&
    leaveCode !== destinationCode &&
    (input.flightTrip === 'openjaw' || Boolean(leaveFrom));
  const built = openJaw
    ? aviasalesOpenJawParams({
        homeCode: originCode,
        arriveCode: destinationCode,
        leaveCode,
        departDate: input.startDate,
        returnDate: input.endDate,
        adults: input.adults,
      })
    : aviasalesParams({
        originCode,
        destinationCode,
        departDate: input.startDate,
        returnDate: input.flightTrip === 'oneway' ? undefined : input.endDate,
        adults: input.adults,
      });
  if (!built) return null;
  const url = travelpayoutsUrl('aviasales', aviasalesTargetUrl(built));
  if (!url) return null;
  return {
    type: 'flights',
    partner: 'Aviasales',
    label: `Flights to ${placeCity(input.destination) || input.destination}`,
    sublabel: 'via Aviasales',
    emoji: '✈️',
    url,
  };
}
