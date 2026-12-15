import OpenAI from 'openai';
import { createServiceSupabaseClient } from '@/lib/supabase';
import { geocodeContextForStop } from '@/lib/trip-stops';
import { normalizeTripStopsFromRow } from '@/lib/trip-stops';
import { tripDayNumberById } from '@/lib/trip-day-count';
import { sortBlocksByTimeOfDay } from '@/lib/itinerary-blocks';
import { OPENAI_MODEL_MINI } from '@/lib/openai-model';
import {
  citySuggestionLimitMessage,
  NEW_CITY_SUGGESTION_CAP,
  blockIdsIn,
  parseThingDetails,
  parseThingSuggestions,
  placeThingKey,
  scheduleIsStale,
  type ThingDetails,
  type ThingSuggestion,
} from '@/lib/place-things';
import type { ItineraryBlock, TimeOfDay } from '@/types/itinerary';
import type { TripStop } from '@/types/trip';
import { supabaseUser } from '@/lib/supabase-user';

export class ThingError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

type UserClient = Awaited<ReturnType<typeof supabaseUser>>;

const PLAN_ERROR = 'Something went wrong planning that. Please try again.';
const SUGGEST_ERROR = 'Something went wrong loading suggestions. Please try again.';

export async function requireOwnedTrip(tripId: string) {
  const supabase = await supabaseUser();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new ThingError('Please sign in.', 401);

  const { data: trip, error } = await supabase.from('trips').select('*').eq('id', tripId).single();
  if (error || !trip) throw new ThingError('Trip not found.', 404);
  if (trip.user_id !== user.id) throw new ThingError('Trip not found.', 404);

  const stops = normalizeTripStopsFromRow(trip);
  return { supabase, user, trip, stops };
}

function stopContext(stops: TripStop[], stopId: string) {
  const stop = stops.find((item) => item.id === stopId);
  if (!stop) throw new ThingError('That stop is not on this trip.');
  const { city, country } = geocodeContextForStop(stop, stops);
  return { stop, city: city.trim(), country: country?.trim() || '' };
}

function tableMissing(error: { message?: string; code?: string } | null) {
  const message = error?.message ?? '';
  return error?.code === 'PGRST205' || /place_thing_suggestions|trip_things|place_suggestion_generations/.test(message);
}

async function cachedSuggestions(placeKey: string): Promise<ThingSuggestion[] | null> {
  const admin = createServiceSupabaseClient();
  const { data, error } = await admin
    .from('place_thing_suggestions')
    .select('items')
    .eq('place_key', placeKey)
    .maybeSingle();
  if (tableMissing(error)) {
    throw new ThingError('Things to do is not set up yet. Run the trip things migration.', 503);
  }
  if (error) {
    console.error('place suggestion read failed:', error);
    throw new ThingError(SUGGEST_ERROR, 500);
  }
  if (!data) return null;
  return parseThingSuggestions(data.items);
}

export async function loadThings(tripId: string) {
  const { supabase, stops } = await requireOwnedTrip(tripId);
  const [thingsRes, daysRes, toursRes] = await Promise.all([
    supabase.from('trip_things').select('*').eq('trip_id', tripId).order('created_at'),
    supabase
      .from('trip_itinerary_days')
      .select('id, stop_id, day_index, date, blocks')
      .eq('trip_id', tripId),
    supabase
      .from('walking_tours')
      .select('id, trip_id, city, country, title')
      .eq('trip_id', tripId),
  ]);

  if (tableMissing(thingsRes.error)) {
    throw new ThingError('Things to do is not set up yet. Run the trip things migration.', 503);
  }
  if (thingsRes.error) {
    console.error('trip things read failed:', thingsRes.error);
    throw new ThingError('Could not load things to do.', 500);
  }

  const keys = new Map<string, { city: string; country: string }>();
  for (const stop of stops) {
    const { city, country } = geocodeContextForStop(stop, stops);
    if (city.trim() && country?.trim()) {
      keys.set(placeThingKey(city, country), { city: city.trim(), country: country.trim() });
    }
  }

  const suggestions: Record<string, ThingSuggestion[]> = {};
  await Promise.all(
    [...keys.entries()].map(async ([key]) => {
      const items = await cachedSuggestions(key);
      if (items) suggestions[key] = items;
    })
  );

  const rawDays = daysRes.data ?? [];
  const stopIds = new Set(stops.map((stop) => stop.id));
  const dayLinks = rawDays.map((day) => ({
    id: String(day.id),
    stop_id: String(day.stop_id),
    blockIds: blockIdsIn(day.blocks),
  }));
  let things = thingsRes.data ?? [];
  const staleIds = things
    .filter((thing) =>
      scheduleIsStale(
        {
          stop_id: String(thing.stop_id),
          block_id: (thing.block_id as string | null) ?? null,
          itinerary_day_id: (thing.itinerary_day_id as string | null) ?? null,
          day_index: (thing.day_index as number | null) ?? null,
          time_of_day: (thing.time_of_day as string | null) ?? null,
        },
        stopIds,
        dayLinks
      )
    )
    .map((thing) => String(thing.id));
  if (staleIds.length) {
    const clearedAt = new Date().toISOString();
    const { error: clearError } = await supabase
      .from('trip_things')
      .update({
        day_index: null,
        block_id: null,
        itinerary_day_id: null,
        time_of_day: null,
        updated_at: clearedAt,
      })
      .eq('trip_id', tripId)
      .in('id', staleIds);
    if (clearError) console.error('clear stale thing schedule failed:', clearError);
    const drop = new Set(staleIds);
    things = things.map((thing) =>
      drop.has(String(thing.id))
        ? { ...thing, day_index: null, block_id: null, itinerary_day_id: null, time_of_day: null }
        : thing
    );
  }

  return {
    things,
    days: rawDays.map((day) => ({
      id: day.id as string,
      stop_id: day.stop_id as string,
      day_index: day.day_index as number,
      date: (day.date as string | null) ?? null,
      blockCount: Array.isArray(day.blocks) ? day.blocks.length : 0,
    })),
    tours: toursRes.data ?? [],
    suggestions,
  };
}

function startOfUtcDayIso(): string {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  return start.toISOString();
}

async function assertCityBudget(userId: string) {
  const admin = createServiceSupabaseClient();
  const { count, error } = await admin
    .from('place_suggestion_generations')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', startOfUtcDayIso());
  if (tableMissing(error)) {
    throw new ThingError('Things to do is not set up yet. Run the trip things migration.', 503);
  }
  if (error) {
    console.error('suggestion cap read failed:', error);
    throw new ThingError(SUGGEST_ERROR, 500);
  }
  if ((count ?? 0) >= NEW_CITY_SUGGESTION_CAP) {
    throw new ThingError(citySuggestionLimitMessage(), 429);
  }
}

export async function showSuggestions(tripId: string, stopId: string) {
  const { user, stops } = await requireOwnedTrip(tripId);
  const { city, country } = stopContext(stops, stopId);
  if (!city || !country) {
    throw new ThingError('This stop needs a city and country before suggestions can load.');
  }
  const key = placeThingKey(city, country);
  const existing = await cachedSuggestions(key);
  if (existing) return { placeKey: key, items: existing, cached: true };

  await assertCityBudget(user.id);
  if (!process.env.OPENAI_API_KEY) throw new ThingError(SUGGEST_ERROR, 500);

  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  let items: ThingSuggestion[] = [];
  try {
    const completion = await openai.chat.completions.create({
      model: OPENAI_MODEL_MINI,
      temperature: 0.4,
      max_tokens: 700,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'You suggest famous things to do in a city. Reply with JSON only: {"items":[{"title":"","why":"","book_ahead":false}]}. Exactly 8 items. Titles are the place or activity a visitor would recognise. why is one short sentence. book_ahead is true only when a ticket or reservation is usually needed.',
        },
        { role: 'user', content: `${city}, ${country}` },
      ],
    });
    items = parseThingSuggestions(JSON.parse(completion.choices[0]?.message?.content || '{}'));
  } catch (error) {
    console.error('thing suggestions failed:', error);
    throw new ThingError(SUGGEST_ERROR, 500);
  }
  if (items.length === 0) throw new ThingError(SUGGEST_ERROR, 500);

  const admin = createServiceSupabaseClient();
  const { error: saveError } = await admin.from('place_thing_suggestions').upsert({
    place_key: key,
    city,
    country,
    items,
  });
  if (saveError) {
    console.error('place suggestion save failed:', saveError);
    throw new ThingError(SUGGEST_ERROR, 500);
  }
  const { error: logError } = await admin.from('place_suggestion_generations').insert({
    user_id: user.id,
    place_key: key,
  });
  if (logError) console.error('suggestion generation log failed:', logError);
  return { placeKey: key, items, cached: false };
}

export async function addThing(
  tripId: string,
  input: { stopId: string; title: string; source?: string; bookAhead?: boolean }
) {
  const { supabase, stops } = await requireOwnedTrip(tripId);
  stopContext(stops, input.stopId);
  const title = input.title.trim().slice(0, 120);
  if (!title) throw new ThingError('Add a name for this item.');
  const source = input.source === 'suggestion' ? 'suggestion' : 'custom';
  const { data, error } = await supabase
    .from('trip_things')
    .insert({
      trip_id: tripId,
      stop_id: input.stopId,
      title,
      source,
      book_ahead: input.bookAhead === true,
    })
    .select('*')
    .single();
  if (error || !data) {
    console.error('trip thing insert failed:', error);
    throw new ThingError('Could not add that item.', 500);
  }
  return data;
}

export async function updateThing(
  tripId: string,
  thingId: string,
  input: { title?: string; done?: boolean }
) {
  const { supabase } = await requireOwnedTrip(tripId);
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof input.title === 'string') {
    const title = input.title.trim().slice(0, 120);
    if (!title) throw new ThingError('Add a name for this item.');
    patch.title = title;
  }
  if (typeof input.done === 'boolean') patch.done = input.done;
  const { data, error } = await supabase
    .from('trip_things')
    .update(patch)
    .eq('id', thingId)
    .eq('trip_id', tripId)
    .select('*')
    .single();
  if (error || !data) throw new ThingError('Could not update that item.', 500);
  return data;
}

export async function removeThing(tripId: string, thingId: string) {
  const { supabase } = await requireOwnedTrip(tripId);
  const thing = await ownedThing(supabase, tripId, thingId);
  if (thing.block_id && thing.itinerary_day_id) {
    await removeBlock(supabase, tripId, thing.itinerary_day_id, thing.block_id);
  }
  const { error } = await supabase.from('trip_things').delete().eq('id', thingId).eq('trip_id', tripId);
  if (error) throw new ThingError('Could not remove that item.', 500);
}

async function sharedPlan(placeKey: string, title: string): Promise<ThingDetails | null> {
  const admin = createServiceSupabaseClient();
  const { data } = await admin
    .from('place_thing_suggestions')
    .select('items')
    .eq('place_key', placeKey)
    .maybeSingle();
  if (!data || !Array.isArray(data.items)) return null;
  const match = data.items.find(
    (item: { title?: string }) =>
      typeof item?.title === 'string' && item.title.toLowerCase() === title.toLowerCase()
  ) as { details?: unknown } | undefined;
  return parseThingDetails(match?.details);
}

async function savePlan(
  supabase: UserClient,
  tripId: string,
  thingId: string,
  details: ThingDetails
) {
  const { data, error } = await supabase
    .from('trip_things')
    .update({
      details,
      book_ahead: details.book_ahead === true,
      updated_at: new Date().toISOString(),
    })
    .eq('id', thingId)
    .eq('trip_id', tripId)
    .select('*')
    .single();
  if (error || !data) throw new ThingError(PLAN_ERROR, 500);
  return data;
}

async function ownedThing(supabase: UserClient, tripId: string, thingId: string) {
  const { data, error } = await supabase
    .from('trip_things')
    .select('*')
    .eq('id', thingId)
    .eq('trip_id', tripId)
    .maybeSingle();
  if (error || !data) throw new ThingError('Item not found.', 404);
  return data;
}

export async function planThing(tripId: string, thingId: string) {
  const { supabase, stops } = await requireOwnedTrip(tripId);
  const thing = await ownedThing(supabase, tripId, thingId);
  const saved = parseThingDetails(thing.details);
  if (saved) return { ...thing, details: saved };

  const { city, country } = stopContext(stops, thing.stop_id);
  if (thing.source === 'suggestion' && city && country) {
    const shared = await sharedPlan(placeThingKey(city, country), String(thing.title));
    if (shared) {
      const reused = await savePlan(supabase, tripId, thingId, shared);
      return reused;
    }
  }
  if (!process.env.OPENAI_API_KEY) throw new ThingError(PLAN_ERROR, 500);
  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  let details: ThingDetails | null = null;
  try {
    const completion = await openai.chat.completions.create({
      model: OPENAI_MODEL_MINI,
      temperature: 0.3,
      max_tokens: 350,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'Reply with JSON only: {"best_time":"","duration":"","cost":"","book_ahead":false,"tips":""}. best_time is when to go. duration is how long. cost is a rough range. book_ahead is true if it should be reserved. tips is one or two practical sentences.',
        },
        { role: 'user', content: `${thing.title} in ${city}${country ? `, ${country}` : ''}` },
      ],
    });
    details = parseThingDetails(JSON.parse(completion.choices[0]?.message?.content || '{}'));
  } catch (error) {
    console.error('plan thing failed:', error);
    throw new ThingError(PLAN_ERROR, 500);
  }
  if (!details) throw new ThingError(PLAN_ERROR, 500);

  const data = await savePlan(supabase, tripId, thingId, details);
  if (thing.block_id && thing.itinerary_day_id) {
    await syncScheduledBooking(
      supabase,
      tripId,
      thing.itinerary_day_id,
      thing.block_id,
      details
    );
  }

  if (thing.source === 'suggestion' && city && country) {
    const admin = createServiceSupabaseClient();
    const key = placeThingKey(city, country);
    const { data: row } = await admin
      .from('place_thing_suggestions')
      .select('items')
      .eq('place_key', key)
      .maybeSingle();
    if (row && Array.isArray(row.items)) {
      const items = row.items.map((item: { title?: string }) =>
        typeof item?.title === 'string' &&
        item.title.toLowerCase() === String(thing.title).toLowerCase()
          ? { ...item, details }
          : item
      );
      await admin.from('place_thing_suggestions').update({ items }).eq('place_key', key);
    }
  }
  return data;
}

async function syncScheduledBooking(
  supabase: UserClient,
  tripId: string,
  dayId: string,
  blockId: string,
  details: ThingDetails
) {
  try {
    const { blocks } = await dayBlocks(supabase, tripId, dayId);
    const next = blocks.map((block) => {
      if (block.id !== blockId) return block;
      const booking =
        details.book_ahead === true
          ? 'book_ahead'
          : details.book_ahead === false
            ? 'free'
            : block.booking;
      const updated: ItineraryBlock = {
        ...block,
        ...(booking ? { booking } : {}),
      };
      if (details.cost) updated.cost_hint = details.cost.slice(0, 80);
      return updated;
    });
    await saveBlocks(supabase, dayId, next);
  } catch (error) {
    console.error('thing booking sync failed:', error);
  }
}

async function dayBlocks(supabase: UserClient, tripId: string, dayId: string) {
  const { data, error } = await supabase
    .from('trip_itinerary_days')
    .select('id, stop_id, day_index, blocks')
    .eq('id', dayId)
    .eq('trip_id', tripId)
    .maybeSingle();
  if (error || !data) throw new ThingError('That day is not on this trip.', 404);
  const blocks = Array.isArray(data.blocks) ? (data.blocks as ItineraryBlock[]) : [];
  return { day: data, blocks };
}

async function saveBlocks(supabase: UserClient, dayId: string, blocks: ItineraryBlock[]) {
  const { error } = await supabase
    .from('trip_itinerary_days')
    .update({ blocks, updated_at: new Date().toISOString() })
    .eq('id', dayId);
  if (error) {
    console.error('thing day update failed:', error);
    throw new ThingError('Could not update that day.', 500);
  }
}

async function removeBlock(supabase: UserClient, tripId: string, dayId: string, blockId: string) {
  const { blocks } = await dayBlocks(supabase, tripId, dayId).catch(() => ({ blocks: null as ItineraryBlock[] | null }));
  if (!blocks) return;
  await saveBlocks(
    supabase,
    dayId,
    blocks.filter((block) => block.id !== blockId)
  );
}

export async function scheduleThing(
  tripId: string,
  thingId: string,
  input: { dayId: string; timeOfDay: TimeOfDay }
) {
  const { supabase, stops } = await requireOwnedTrip(tripId);
  const thing = await ownedThing(supabase, tripId, thingId);
  const time = input.timeOfDay;
  if (time !== 'morning' && time !== 'afternoon' && time !== 'evening') {
    throw new ThingError('Choose morning, afternoon, or evening.');
  }

  const { day, blocks } = await dayBlocks(supabase, tripId, input.dayId);
  const staying = blocks.filter((block) => block.id !== thing.block_id);
  if (staying.length >= 6) throw new ThingError('That day already has 6 blocks.', 409);

  if (thing.block_id && thing.itinerary_day_id && thing.itinerary_day_id !== day.id) {
    await removeBlock(supabase, tripId, thing.itinerary_day_id, thing.block_id);
  }

  const details = parseThingDetails(thing.details);
  const description = [
    details?.best_time ? `Best time: ${details.best_time}` : '',
    details?.duration ?? '',
    details?.tips ?? '',
  ]
    .filter(Boolean)
    .join(' ');
  const block: ItineraryBlock = {
    id: crypto.randomUUID(),
    time_of_day: time,
    title: thing.title,
    description: description || thing.title,
    booking: thing.book_ahead || details?.book_ahead ? 'book_ahead' : 'free',
  };
  if (details?.cost) block.cost_hint = details.cost.slice(0, 80);

  await saveBlocks(supabase, day.id, sortBlocksByTimeOfDay([...staying, block]));

  const { data: allDays } = await supabase
    .from('trip_itinerary_days')
    .select('id, stop_id, day_index')
    .eq('trip_id', tripId);
  const numbered = (allDays ?? []).map((row) => ({
    id: String(row.id),
    stop_id: String(row.stop_id),
    day_index: Number(row.day_index),
  }));
  const dayNumber = tripDayNumberById(stops, numbered).get(String(day.id)) ?? Number(day.day_index);

  const { data, error } = await supabase
    .from('trip_things')
    .update({
      block_id: block.id,
      itinerary_day_id: day.id,
      day_index: dayNumber,
      time_of_day: time,
      updated_at: new Date().toISOString(),
    })
    .eq('id', thingId)
    .eq('trip_id', tripId)
    .select('*')
    .single();
  if (error || !data) throw new ThingError('Could not add that to the day.', 500);
  return data;
}
