/**
 * GPT-4o generation for light day-by-day starting-point plans — one call per stop.
 */

import OpenAI from 'openai';
import { OPENAI_MODEL } from '@/lib/openai-model';
import { parseItineraryBlock } from '@/lib/itinerary-blocks';
import {
  applyTravelNotesToDays,
  normalizeTravelNoteText,
  parseTravelNoteKind,
  type TravelNoteContext,
} from '@/lib/itinerary-travel-note';
import { generationDayCount } from '@/lib/trip-day-count';
import type { GeneratedItineraryDay, ItineraryBlock } from '@/types/itinerary';

const openai = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

export interface StopGenerationInput {
  city: string;
  country: string;
  nights: number;
  vibes?: string | null;
  additionalDetails?: string | null;
  isFirstStop?: boolean;
  isLastStop?: boolean;
  prevCity?: string | null;
  nextCity?: string | null;
  stayLocal?: 'in-town' | 'day' | 'weekend' | null;
  homeCity?: string | null;
  groundLabel?: string | null;
  /** Override the day count. A single-day regenerate passes 1. */
  dayCount?: number;
  /** Append only the checkout morning. Does not rebuild the rest of the stop. */
  departureDayOnly?: boolean;
}

export interface RegenerateDayInput extends StopGenerationInput {
  dayIndex: number;
  currentBlocks: ItineraryBlock[];
  guidance?: string | null;
}

function blockId(): string {
  return `blk-${Math.random().toString(36).slice(2, 10)}`;
}

function buildSystemPrompt(stayLocal?: StopGenerationInput['stayLocal']): string {
  const stayLocalRules = stayLocal
    ? `

STAY LOCAL
- Do not mention airports, flights, airfare, or flying.
- ${
  stayLocal === 'in-town'
    ? 'This plan is in the traveler’s own city. Use neighbourhoods, food, and at least one walking tour of a real area. Travel notes are walking or local transit from home.'
    : 'Travel notes describe the drive, ferry, transit, or train from the home city, with a rough duration. This stop is the only stop.'
}`
    : '';
  const travelNoteRule = stayLocal
    ? '- First and last generated days MUST include a short "travel_note" (1-2 practical sentences) about getting around on the ground: walk, local transit, drive, ferry, or train. Do not mention an airport or a flight.'
    : '- First and last generated days MUST include a short "travel_note" (1-2 practical sentences, not turn-by-turn directions): airport/station to hotel on arrival; hotel to airport/station on the trip\'s last day. If there is a next stop, the last generated day gets an onward note — checkout is the NEXT morning, which is the next city\'s arrival date and has NO itinerary row here. On the trip\'s final stop, the last day IS that checkout morning and the trip home — include it.';
  return `You are generating a starting-point day-by-day plan for one stop on a traveler's trip. This is a DRAFT the traveler will personally edit, add to, and remove from — not a finished product. Write it that way: light, concrete, and easy to change, not exhaustive or padded.${stayLocalRules}

RULES
- Generate exactly the requested number of days.
- Each day gets 2-3 blocks. Never more than 3. A quiet arrival day or a slow last day can have just 1-2.
- Each block has a time_of_day (morning, afternoon, or evening), a short title (5-8 words, concrete), and a 1-2 sentence description that's specific but short.
- Each block MUST include a "place" — a real, geocodable named location in this city (landmark, neighborhood, market, museum, park, or a specific restaurant/street). Never "the area", "downtown", or the city name alone.
- Each block MUST include numeric "lat" and "lng" (WGS84) for that place. Prefer the actual site, not the city centroid.
- Each block MUST include "booking": "free", "pay_on_arrival", or "book_ahead". free = a walk, hike, viewpoint, park, or beach. pay_on_arrival = a meal, cafe, or ticket you can buy at the door. book_ahead = a tour, reserved seat, garden, hot spring, or class you should book before the trip.
- Optional "cost_hint": a short price note such as "reserve ahead", or "".
- No filler language. Never write "explore the vibrant streets of" or "discover the magic of".
- Don't repeat the same activity type two days running unless the place genuinely calls for it.
- Day 1 should account for arrival (lighter); if this is the last stop, the final day should account for departure.
${travelNoteRule}
- Middle days omit travel_note.
- Reflect traveler notes and vibes where specific, but don't force every block to reference them.
- Ground every suggestion in something real about the city — neighborhoods, dish names, landmarks.

OUTPUT — strict JSON, no prose, no markdown fences:
{
  "days": [
    {
      "day_index": 1,
      "travel_note": "string",
      "travel_note_kind": "arrival",
      "blocks": [
        {
          "time_of_day": "morning",
          "title": "string",
          "description": "string",
          "place": "string",
          "lat": 0,
          "lng": 0,
          "booking": "free",
          "cost_hint": ""
        }
      ]
    }
  ]
}`;
}

function buildUserPrompt(input: StopGenerationInput): string {
  const count = generationDayCount(input);
  const city = input.city.trim() || 'this city';
  const lines = [
    `City: ${input.city.trim()}`,
    `Country: ${input.country.trim()}`,
    `Nights: ${input.nights}`,
    input.vibes ? `Trip vibes: ${input.vibes}` : null,
    input.additionalDetails
      ? `Traveler notes: ${input.additionalDetails}\nApply only the notes that fit this stop. Do not force a must-do from another place onto this day.`
      : null,
    input.isFirstStop ? 'This is the first stop on the trip (account for arrival).' : null,
    input.isLastStop && !input.departureDayOnly
      ? 'This is the final stop on the trip. The last day is the checkout morning and the trip home.'
      : null,
    input.stayLocal === 'in-town'
      ? 'Include one block that is a walking tour in a real neighbourhood of this city.'
      : null,
    input.stayLocal && input.stayLocal !== 'in-town' && input.homeCity
      ? `Getting there from ${input.homeCity} is by ${input.groundLabel || 'drive, ferry, or train'}, not a plane.`
      : null,
    input.prevCity ? `Arriving from: ${input.prevCity}` : null,
    input.nextCity
      ? `Next stop after this one: ${input.nextCity}. Checkout morning is that city's arrival date — do not generate an extra day for checkout; put the onward travel_note on the last generated day.`
      : null,
    input.departureDayOnly
      ? `Generate exactly 1 day: the checkout morning in ${city}. Check out, keep the morning light, and travel home. Do not plan a full sightseeing day.`
      : input.isLastStop && input.nights < 1
        ? 'Generate exactly 1 day. There is no overnight stay. Include heading home on this day.'
        : input.isLastStop
          ? `Generate exactly ${count} days. The last day is the morning you leave. The earlier days cover the ${input.nights} night${input.nights === 1 ? '' : 's'} you stay.`
          : `Generate exactly ${count} days.`,
  ].filter(Boolean);

  return lines.join('\n');
}

function buildRegenerateUserPrompt(input: RegenerateDayInput): string {
  const base = buildUserPrompt({ ...input, nights: 1, dayCount: 1 });
  const current = JSON.stringify(
    input.currentBlocks.map(({ time_of_day, title, description, place, lat, lng }) => ({
      time_of_day,
      title,
      description,
      ...(place ? { place } : {}),
      ...(typeof lat === 'number' ? { lat } : {}),
      ...(typeof lng === 'number' ? { lng } : {}),
    }))
  );
  return [
    base,
    `Regenerate ONLY day ${input.dayIndex} for ${input.city}, ${input.country}.`,
    `CURRENT BLOCKS: ${current}`,
    input.guidance ? `USER GUIDANCE: ${input.guidance}` : null,
    'Revise this day only. Keep what works; change what the guidance asks for.',
    'If this is day 1 or the last day of the stop, include travel_note; otherwise omit it.',
    'Return JSON with a single day: { "days": [{ "day_index": 1, "blocks": [...], "travel_note": "string" }] }',
  ]
    .filter(Boolean)
    .join('\n');
}

function normalizeBlocks(raw: unknown): Omit<ItineraryBlock, 'id'>[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 3)
    .map((b) => {
      const parsed = parseItineraryBlock(b);
      if (!parsed?.title) return null;
      const { id: _id, ...rest } = parsed;
      if (!rest.description) rest.description = rest.title;
      return rest;
    })
    .filter((b): b is Omit<ItineraryBlock, 'id'> => b !== null);
}

function normalizeDays(raw: unknown, expectedCount: number): GeneratedItineraryDay[] {
  const root =
    raw && typeof raw === 'object' && Array.isArray((raw as { days?: unknown }).days)
      ? (raw as { days: unknown[] }).days
      : Array.isArray(raw)
        ? raw
        : [];

  const days: GeneratedItineraryDay[] = [];
  for (let i = 0; i < expectedCount; i++) {
    const entry = root[i];
    const o = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
    const blocks = normalizeBlocks(o.blocks);
    days.push({
      day_index: i + 1,
      blocks:
        blocks.length > 0
          ? blocks
          : fallbackDayBlocks(i + 1, expectedCount).blocks,
      travel_note: normalizeTravelNoteText(o.travel_note),
      travel_note_kind: parseTravelNoteKind(o.travel_note_kind) ?? undefined,
    });
  }
  return days;
}

function fallbackDayBlocks(
  dayIndex: number,
  totalDays: number,
  city?: string
): GeneratedItineraryDay {
  const place = city?.trim() || 'the area';
  const isFirst = dayIndex === 1;
  const isLast = dayIndex === totalDays;
  const blocks: Omit<ItineraryBlock, 'id'>[] = [];

  if (isFirst) {
    blocks.push({
      time_of_day: 'afternoon',
      title: `Check in and settle near ${place}`,
      description: `Drop bags, grab a coffee nearby, and take a short walk to get oriented.`,
    });
    blocks.push({
      time_of_day: 'evening',
      title: `Easy first dinner in ${place}`,
      description: `Pick a well-reviewed local spot close to where you're staying — keep it low-key after travel.`,
    });
  } else if (isLast) {
    blocks.push({
      time_of_day: 'morning',
      title: `Last highlights around ${place}`,
      description: `Hit one must-see spot or market you haven't done yet, staying close to your base.`,
    });
    blocks.push({
      time_of_day: 'afternoon',
      title: 'Pack up and head out',
      description: `Light lunch, collect belongings, and allow buffer time for your onward transfer.`,
    });
  } else {
    blocks.push({
      time_of_day: 'morning',
      title: `Explore a key ${place} neighborhood`,
      description: `Walk the main streets, pop into a local café, and see what catches your eye.`,
    });
    blocks.push({
      time_of_day: 'afternoon',
      title: 'One signature experience',
      description: `Book or visit a standout attraction, viewpoint, or food market that's specific to this city.`,
    });
    blocks.push({
      time_of_day: 'evening',
      title: 'Dinner and an early night',
      description: `Try a local dish you've heard about — save energy for tomorrow.`,
    });
  }

  return { day_index: dayIndex, blocks };
}

function fallbackDaysForStop(input: StopGenerationInput): GeneratedItineraryDay[] {
  const city = input.city.trim() || 'town';
  if (input.departureDayOnly) {
    const index = Math.max(1, Math.round(input.nights) + 1);
    return applyTravelNotesToDays([fallbackDayBlocks(index, index, city)], {
      ...travelContext(input),
      totalDays: index,
    });
  }
  const count = generationDayCount(input);
  return applyTravelNotesToDays(
    Array.from({ length: count }, (_, i) => fallbackDayBlocks(i + 1, count, city)),
    travelContext(input)
  );
}

function travelContext(input: StopGenerationInput): TravelNoteContext {
  return {
    city: input.city,
    isLastStop: !!input.isLastStop,
    prevCity: input.prevCity,
    nextCity: input.nextCity,
    stayLocal: input.stayLocal,
    homeCity: input.homeCity,
    groundLabel: input.groundLabel,
  };
}

function scrubStayLocalDays(
  days: GeneratedItineraryDay[],
  input: StopGenerationInput
): GeneratedItineraryDay[] {
  if (!input.stayLocal) return days;
  return days.map((day) => ({
    ...day,
    blocks: day.blocks.map((block) => {
      const flighty = /\b(airports?|airfares?|flights?|flying)\b/i;
      return {
        ...block,
        title: flighty.test(block.title) ? 'A neighbourhood walk' : block.title,
        description: flighty.test(block.description ?? '')
          ? 'Walk a nearby neighbourhood and stop for something local to eat.'
          : block.description,
      };
    }),
  }));
}

async function callOpenAI(
  userPrompt: string,
  expectedDays: number,
  stayLocal?: StopGenerationInput['stayLocal']
): Promise<GeneratedItineraryDay[]> {
  if (!openai) return [];

  const completion = await openai.chat.completions.create({
    model: OPENAI_MODEL,
    temperature: 0.6,
    max_tokens: 3500,
    messages: [
      { role: 'system', content: buildSystemPrompt(stayLocal) },
      { role: 'user', content: userPrompt },
    ],
  });

  const raw = completion.choices[0]?.message?.content?.trim() ?? '';
  const jsonStr = raw.replace(/^```json?\s*/i, '').replace(/```\s*$/, '');
  const parsed = JSON.parse(jsonStr) as unknown;
  return normalizeDays(parsed, expectedDays);
}

/** Generate all days for one stop in a single GPT-4o call. */
export async function generateItineraryDaysForStop(
  input: StopGenerationInput
): Promise<GeneratedItineraryDay[]> {
  const count = generationDayCount(input);

  try {
    const days = await callOpenAI(buildUserPrompt(input), count, input.stayLocal);
    if (days.length > 0) {
      return scrubStayLocalDays(applyTravelNotesToDays(days, travelContext(input)), input);
    }
  } catch (err) {
    console.error('generateItineraryDaysForStop failed:', err);
  }

  return scrubStayLocalDays(fallbackDaysForStop(input), input);
}

/** Regenerate a single day with optional user guidance. */
export async function regenerateItineraryDay(
  input: RegenerateDayInput
): Promise<GeneratedItineraryDay> {
  try {
    const days = await callOpenAI(buildRegenerateUserPrompt(input), 1, input.stayLocal);
    if (days[0]?.blocks?.length) {
      const [withNote] = applyTravelNotesToDays(
        [{ ...days[0], day_index: input.dayIndex }],
        { ...travelContext(input), totalDays: Math.max(1, input.nights) }
      );
      return withNote;
    }
  } catch (err) {
    console.error('regenerateItineraryDay failed:', err);
  }

  return applyTravelNotesToDays(
    [fallbackDayBlocks(input.dayIndex, input.nights, input.city)],
    { ...travelContext(input), totalDays: Math.max(1, input.nights) }
  )[0];
}

/** Attach stable block ids for DB persistence. */
export function withBlockIds(days: GeneratedItineraryDay[]): GeneratedItineraryDay[] {
  return days.map((day) => ({
    ...day,
    blocks: day.blocks.map((b) => ({ ...b, id: blockId() })),
  }));
}

export function newBlankBlock(): ItineraryBlock {
  return {
    id: blockId(),
    time_of_day: 'afternoon',
    title: '',
    description: '',
  };
}
