/**
 * Typical conditions for a travel month, from multi-year daily means.
 * This is not today's forecast. Open-Meteo needs no API key.
 */

export type TypicalWeather = {
  temp: number;
  condition: string;
  icon: string;
  summary: string;
};

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const cache = new Map<string, TypicalWeather | null>();

function monthIndex(isoDate?: string): number | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const month = Number(isoDate.slice(5, 7));
  if (month < 1 || month > 12) return null;
  return month;
}

function feel(temp: number): string {
  if (temp < 5) return 'cold';
  if (temp < 12) return 'chilly';
  if (temp < 18) return 'cool';
  if (temp < 24) return 'mild';
  if (temp < 30) return 'warm';
  return 'hot';
}

function iconFor(temp: number): string {
  if (temp < 5) return '❄️';
  if (temp < 12) return '🧥';
  if (temp < 18) return '⛅';
  if (temp < 24) return '🌤️';
  if (temp < 30) return '☀️';
  return '🌡️';
}

type GeoHit = { name?: string; country?: string; latitude: number; longitude: number };

async function geocode(city: string, country?: string): Promise<GeoHit | null> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=5&language=en&format=json`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) return null;
  const json = (await res.json()) as { results?: GeoHit[] };
  const results = json.results ?? [];
  if (results.length === 0) return null;
  const wanted = country?.trim().toLowerCase();
  if (!wanted) return results[0];
  return (
    results.find((hit) => hit.country?.trim().toLowerCase() === wanted) ??
    results.find((hit) => hit.country?.toLowerCase().includes(wanted)) ??
    results[0]
  );
}

export async function typicalWeatherForMonth(
  city: string,
  country: string | undefined,
  isoDate: string | undefined
): Promise<TypicalWeather | null> {
  const month = monthIndex(isoDate);
  const place = city.trim();
  if (!place || month == null) return null;

  const key = `${place.toLowerCase()}|${(country ?? '').trim().toLowerCase()}|${month}`;
  if (cache.has(key)) return cache.get(key) ?? null;

  try {
    const geo = await geocode(place, country);
    if (!geo) {
      cache.set(key, null);
      return null;
    }
    const url =
      `https://archive-api.open-meteo.com/v1/archive?latitude=${geo.latitude}&longitude=${geo.longitude}` +
      `&start_date=2016-01-01&end_date=2024-12-31&daily=temperature_2m_mean,precipitation_sum&timezone=UTC`;
    const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!res.ok) {
      cache.set(key, null);
      return null;
    }
    const json = (await res.json()) as {
      daily?: { time?: string[]; temperature_2m_mean?: Array<number | null>; precipitation_sum?: Array<number | null> };
    };
    const times = json.daily?.time ?? [];
    const temps = json.daily?.temperature_2m_mean ?? [];
    const rain = json.daily?.precipitation_sum ?? [];
    const monthTemps: number[] = [];
    const monthRain: number[] = [];
    for (let i = 0; i < times.length; i++) {
      if (Number(times[i]?.slice(5, 7)) !== month) continue;
      const temp = temps[i];
      if (typeof temp === 'number' && Number.isFinite(temp)) monthTemps.push(temp);
      const wet = rain[i];
      if (typeof wet === 'number' && Number.isFinite(wet)) monthRain.push(wet);
    }
    if (monthTemps.length < 20) {
      cache.set(key, null);
      return null;
    }
    const temp = Math.round(monthTemps.reduce((sum, value) => sum + value, 0) / monthTemps.length);
    const wetDays = monthRain.filter((value) => value >= 5).length;
    const wetShare = monthRain.length ? wetDays / monthRain.length : 0;
    const oftenWet = wetShare > 0.55;
    const condition = oftenWet ? 'Often wet' : feel(temp);
    const monthName = MONTHS[month - 1];
    const summary = oftenWet
      ? `Typical ${monthName} · often wet, around ${temp}°C`
      : `Typical ${monthName} · ${feel(temp)}, around ${temp}°C`;
    const typical: TypicalWeather = { temp, condition, icon: iconFor(temp), summary };
    cache.set(key, typical);
    return typical;
  } catch {
    cache.set(key, null);
    return null;
  }
}
