import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';
import { createServiceSupabaseClient } from '@/lib/supabase';
import { requireOwnedTrip, ThingError } from '@/lib/trip-things-api';
import { geocodeContextForStop } from '@/lib/trip-stops';
import {
  citySuggestionLimitMessage,
  NEW_CITY_SUGGESTION_CAP,
} from '@/lib/place-things';
import { explorePlaceKey, parseExploreStyle, type ExploreStyle } from '@/lib/explore-style';
import { generateExploreTour } from '@/lib/explore-tour';

export const dynamic = 'force-dynamic';

const STYLE_SQL =
  'Explore styles are not saved yet. Run supabase/migrations/20261216_place_explore_styles.sql in the Supabase SQL editor, then refresh.';

function missing(error: { code?: string; message?: string } | null, table: string) {
  if (!error) return false;
  return error.code === 'PGRST205' || (error.message || '').includes(table);
}

function startOfUtcDayIso(): string {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  return start.toISOString();
}

async function stylesFor(keys: string[]) {
  if (keys.length === 0) return { styles: new Map<string, ExploreStyle>(), pendingSql: false };
  const admin = createServiceSupabaseClient();
  const { data, error } = await admin
    .from('place_explore_styles')
    .select('place_key, explore_style')
    .in('place_key', keys);
  if (missing(error, 'place_explore_styles')) {
    return { styles: new Map<string, ExploreStyle>(), pendingSql: true };
  }
  if (error) throw new ThingError('Could not load explore styles.', 500);
  const styles = new Map<string, ExploreStyle>();
  for (const row of data ?? []) {
    const style = parseExploreStyle(row.explore_style);
    if (style && typeof row.place_key === 'string') styles.set(row.place_key, style);
  }
  return { styles, pendingSql: false };
}

function tourBelongsToTrip(
  tour: { trip_id?: string | null; city?: string | null; country?: string | null },
  tripId: string,
  placeKeys: Set<string>
) {
  if (tour.trip_id === tripId) return true;
  if (tour.trip_id) return false;
  return placeKeys.has(explorePlaceKey(String(tour.city || ''), String(tour.country || '')));
}

async function toursForTrip(userId: string, tripId: string, placeKeys: string[]) {
  const admin = createServiceSupabaseClient();
  const { data } = await admin
    .from('walking_tours')
    .select('id, city, country, trip_id')
    .eq('user_id', userId);
  const keys = new Set(placeKeys);
  return (data ?? []).filter((tour) => tourBelongsToTrip(tour, tripId, keys));
}

async function rememberStyle(city: string, country: string, style: ExploreStyle) {
  const admin = createServiceSupabaseClient();
  const { error } = await admin.from('place_explore_styles').upsert({
    place_key: explorePlaceKey(city, country),
    city,
    country,
    explore_style: style,
  });
  return !missing(error, 'place_explore_styles') && !error;
}

async function assertCityBudget(userId: string, placeKey: string) {
  const admin = createServiceSupabaseClient();
  const { data, error } = await admin
    .from('place_suggestion_generations')
    .select('place_key')
    .eq('user_id', userId)
    .gte('created_at', startOfUtcDayIso());
  if (missing(error, 'place_suggestion_generations')) {
    throw new ThingError('Things to do is not set up yet. Run the trip things migration.', 503);
  }
  if (error) throw new ThingError('Could not check today’s city limit.', 500);
  const keys = new Set((data ?? []).map((row) => String(row.place_key || '')).filter(Boolean));
  if (keys.has(placeKey)) return false;
  if (keys.size >= NEW_CITY_SUGGESTION_CAP) {
    throw new ThingError(citySuggestionLimitMessage(), 429);
  }
  return true;
}

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const { user, stops } = await requireOwnedTrip(id);
    const keys = stops
      .map((stop) => {
        const { city, country } = geocodeContextForStop(stop, stops);
        return city && country ? explorePlaceKey(city, country) : '';
      })
      .filter(Boolean);
    const { styles, pendingSql } = await stylesFor(keys);
    const tours = await toursForTrip(user.id, id, keys);
    const byCity = new Map<string, string>();
    for (const tour of tours) {
      const key = explorePlaceKey(String(tour.city || ''), String(tour.country || ''));
      if (tour.id && !byCity.has(key)) byCity.set(String(key), String(tour.id));
    }
    return NextResponse.json({
      styles: Object.fromEntries(styles),
      tours: Object.fromEntries(byCity),
      pendingSql,
    });
  } catch (error) {
    const status = error instanceof ThingError ? error.status : 500;
    const message = error instanceof Error ? error.message : 'Could not load explore.';
    return NextResponse.json({ error: message }, { status });
  }
}

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const { user, stops } = await requireOwnedTrip(id);
    const body = await request.json().catch(() => ({}));
    const stopId = typeof body.stopId === 'string' ? body.stopId : '';
    const anyway = body.anyway === true;
    const stop = stops.find((item) => item.id === stopId);
    if (!stop) throw new ThingError('That stop is not on this trip.', 404);
    const { city, country } = geocodeContextForStop(stop, stops);
    if (!city || !country) throw new ThingError('This stop needs a city and country first.');
    const key = explorePlaceKey(city, country);

    const admin = createServiceSupabaseClient();
    const existing = (await toursForTrip(user.id, id, [key])).find(
      (tour) => explorePlaceKey(String(tour.city || ''), String(tour.country || '')) === key
    );
    const existingId = existing?.id ? String(existing.id) : '';
    if (existingId && !anyway) {
      return NextResponse.json({ tourId: existingId, style: null, view: true });
    }

    const { styles, pendingSql } = await stylesFor([key]);
    let style: ExploreStyle | 'decide' = styles.get(key) ?? 'decide';
    if (anyway) style = 'city_walk';
    if (style === 'none') {
      return NextResponse.json({ style: 'none', tourId: null, pendingSql });
    }

    if (!process.env.OPENAI_API_KEY) throw new ThingError('OpenAI not configured', 500);
    const charge = await assertCityBudget(user.id, key);
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const tour = await generateExploreTour(openai, city, country, style);
    if (charge) {
      await admin.from('place_suggestion_generations').insert({ user_id: user.id, place_key: key });
    }
    const saved = await rememberStyle(city, country, tour.style);
    if (tour.style === 'none' || tour.stops.length === 0) {
      return NextResponse.json({
        style: 'none',
        tourId: null,
        pendingSql: pendingSql || !saved,
      });
    }

    const tourId = crypto.randomUUID();
    const row = {
      id: tourId,
      user_id: user.id,
      trip_id: id,
      city,
      country,
      title: tour.title,
      stops: tour.stops,
    };
    let { error } = await admin.from('walking_tours').insert(row);
    if (error?.code === '23503') {
      const retry = await admin.from('walking_tours').insert({ ...row, trip_id: null });
      error = retry.error;
    }
    if (error) {
      console.error('explore tour save failed:', error);
      throw new ThingError('The route was made but could not be saved.', 500);
    }
    return NextResponse.json({
      tourId,
      style: tour.style,
      title: tour.title,
      pendingSql: pendingSql || !saved,
    });
  } catch (error) {
    const status = error instanceof ThingError ? error.status : 500;
    const message = error instanceof Error ? error.message : 'Could not make that route.';
    return NextResponse.json({ error: message }, { status });
  }
}
