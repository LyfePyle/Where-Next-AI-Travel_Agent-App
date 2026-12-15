import { normalizePlaceKey } from '@/lib/geocode-disambiguation';

export const NEW_CITY_SUGGESTION_CAP = 10;

export function citySuggestionLimitMessage(): string {
  return `You've reached today's limit of ${NEW_CITY_SUGGESTION_CAP} new cities. You can still add your own items.`;
}

export type ScheduledThingLink = {
  stop_id: string;
  block_id?: string | null;
  itinerary_day_id?: string | null;
  day_index?: number | null;
  time_of_day?: string | null;
};

export type ThingDayLink = {
  id: string;
  stop_id: string;
  blockIds: ReadonlySet<string>;
};

/** True when a saved day link no longer matches the trip. */
export function scheduleIsStale(
  thing: ScheduledThingLink,
  stopIds: ReadonlySet<string>,
  days: readonly ThingDayLink[]
): boolean {
  const linked = Boolean(
    thing.block_id || thing.itinerary_day_id || thing.day_index != null || thing.time_of_day
  );
  if (!linked) return false;
  if (!stopIds.has(thing.stop_id)) return true;
  if (!thing.itinerary_day_id || !thing.block_id) return true;
  const day = days.find((item) => item.id === thing.itinerary_day_id);
  if (!day || day.stop_id !== thing.stop_id) return true;
  return !day.blockIds.has(thing.block_id);
}

export function blockIdsIn(blocks: unknown): Set<string> {
  if (!Array.isArray(blocks)) return new Set();
  const ids = new Set<string>();
  for (const block of blocks) {
    if (!block || typeof block !== 'object') continue;
    const id = (block as { id?: unknown }).id;
    if (typeof id === 'string' && id) ids.add(id);
  }
  return ids;
}

export type ThingSuggestion = {
  title: string;
  why: string;
  book_ahead: boolean;
};

export type ThingDetails = {
  best_time?: string;
  duration?: string;
  cost?: string;
  book_ahead?: boolean;
  tips?: string;
};

export function placeThingKey(city: string, country: string): string {
  return `${normalizePlaceKey(city)}|${normalizePlaceKey(country)}`;
}

export function parseThingSuggestions(raw: unknown): ThingSuggestion[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { items?: unknown }).items)
      ? (raw as { items: unknown[] }).items
      : [];
  const items: ThingSuggestion[] = [];
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    const title = typeof row.title === 'string' ? row.title.trim().slice(0, 120) : '';
    if (!title) continue;
    const why = typeof row.why === 'string' ? row.why.trim().slice(0, 180) : '';
    items.push({
      title,
      why,
      book_ahead: row.book_ahead === true,
    });
    if (items.length >= 8) break;
  }
  return items;
}

export function parseThingDetails(raw: unknown): ThingDetails | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const pick = (key: string, max: number) =>
    typeof row[key] === 'string' ? row[key].trim().slice(0, max) : '';
  const details: ThingDetails = {};
  const best = pick('best_time', 80);
  const duration = pick('duration', 40);
  const cost = pick('cost', 40);
  const tips = pick('tips', 280);
  if (best) details.best_time = best;
  if (duration) details.duration = duration;
  if (cost) details.cost = cost;
  if (tips) details.tips = tips;
  if (typeof row.book_ahead === 'boolean') details.book_ahead = row.book_ahead;
  return Object.keys(details).length ? details : null;
}
