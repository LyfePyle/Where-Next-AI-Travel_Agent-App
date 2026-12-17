import OpenAI from 'openai';
import { viatorLink } from '@/lib/affiliates';
import { klookLink } from '@/lib/travelpayouts';
import { OPENAI_MODEL_MINI } from '@/lib/openai-model';
import {
  exploreStopRange,
  parseExploreStyle,
  type ExploreStyle,
} from '@/lib/explore-style';
import { normalizeStop, type TourStop } from '@/lib/tour-generate-core';
import { orderTourStops } from '@/lib/tour-order';

export type ExploreTourStop = TourStop & {
  book_links?: { partner: string; label: string; url: string }[];
};

function bookLinks(city: string, country: string) {
  const place = `${city}, ${country}`;
  const links = [
    { partner: 'Viator', label: viatorLink(place).label, url: viatorLink(place).url },
  ];
  const klook = klookLink(place);
  if (klook) links.push({ partner: 'Klook', label: klook.label, url: klook.url });
  return links;
}

export async function generateExploreTour(
  openai: OpenAI,
  city: string,
  country: string,
  style: ExploreStyle | 'decide'
): Promise<{ style: ExploreStyle; title: string; stops: ExploreTourStop[] }> {
  const known = style === 'decide' ? null : style;
  const range = exploreStopRange(known ?? 'city_walk');
  const styleLine = known
    ? `The style is already decided: ${known}. Build ${range.shape}.`
    : `Choose explore_style first: "city_walk" (major city, 5-8 walking stops), "town_stroll" (small town, 2-4 stops), "day_outing" (island, beach, or nature: spots, a boat or snorkel, viewpoints), or "none" (nothing sensible to route). Then build that route. If you choose "none", return an empty stops array.`;

  const completion = await openai.chat.completions.create({
    model: OPENAI_MODEL_MINI,
    temperature: 0.4,
    max_tokens: 1400,
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content:
          'You are a JSON API for one place. Reply with raw JSON only: {"explore_style":"city_walk|town_stroll|day_outing|none","title":"","stops":[{"name":"","description":"","local_tip":"","lat":0,"lng":0,"order":1}]}. Use real coordinates inside the place. Do not invent affiliate URLs.',
      },
      { role: 'user', content: `${city}, ${country}\n${styleLine}` },
    ],
  });

  const raw = completion.choices[0]?.message?.content?.trim() || '{}';
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  const decided = known ?? parseExploreStyle(parsed.explore_style) ?? 'city_walk';
  const title = typeof parsed.title === 'string' && parsed.title.trim()
    ? parsed.title.trim()
    : decided === 'day_outing'
      ? `Day outing: ${city}`
      : decided === 'town_stroll'
        ? `Town stroll: ${city}`
        : `Walking tour: ${city}`;
  const wanted = exploreStopRange(decided);
  const rawStops = Array.isArray(parsed.stops) ? parsed.stops : [];
  let stops: ExploreTourStop[] = rawStops
    .map((stop, index) =>
      normalizeStop(stop && typeof stop === 'object' ? (stop as Record<string, unknown>) : {}, index)
    )
    .filter((stop) => stop.name);
  if (wanted.max > 0) stops = stops.slice(0, wanted.max);
  if (decided === 'none') stops = [];
  if (decided === 'day_outing') {
    const links = bookLinks(city, country);
    stops = stops.map((stop) => ({ ...stop, book_links: links }));
  }
  return { style: decided, title, stops: orderTourStops(stops) };
}
