/**
 * When a stop's city or country changes, replace that stop's preview.
 * Date edits do not call the model. Slovensko and Slovakia are the same place.
 */

import { englishCountryName } from '@/lib/english-country';
import { generateStopPreview } from '@/lib/generate-stop-preview';
import { stopPlaceIdentity, upsertStopPreviewInSuggestions } from '@/lib/trip-preview';
import type { TripStop } from '@/types/trip';

export async function refreshChangedStopPreviews(
  previous: TripStop[],
  next: TripStop[],
  suggestions: unknown,
  context?: { vibe?: string; budgetAmount?: number }
): Promise<unknown | null> {
  let updated = suggestions;
  let changed = false;

  for (const stop of next) {
    const before = previous.find((item) => item.id === stop.id);
    if (!before || stopPlaceIdentity(before) === stopPlaceIdentity(stop)) continue;
    const city = (stop.city || stop.destination.split(',')[0] || '').trim();
    const country = englishCountryName(
      (stop.country || stop.destination.split(',').slice(-1)[0] || '').trim()
    );
    if (!city || !country) continue;
    const preview = await generateStopPreview(city, country, context);
    updated = upsertStopPreviewInSuggestions(
      updated,
      { ...preview, destination: stop.destination },
      before.destination
    );
    changed = true;
  }

  return changed ? updated : null;
}
