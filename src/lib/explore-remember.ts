import { createServiceSupabaseClient } from '@/lib/supabase';
import { explorePlaceKey, type ExploreStyle } from '@/lib/explore-style';

/** Best-effort. A missing table must not block saving the trip. */
export async function rememberExploreStyles(
  rows: { city?: string; country?: string; style?: ExploreStyle }[]
) {
  const ready = rows.filter((row) => row.city?.trim() && row.country?.trim() && row.style);
  if (ready.length === 0) return;
  try {
    const admin = createServiceSupabaseClient();
    await admin.from('place_explore_styles').upsert(
      ready.map((row) => ({
        place_key: explorePlaceKey(row.city!.trim(), row.country!.trim()),
        city: row.city!.trim(),
        country: row.country!.trim(),
        explore_style: row.style,
      }))
    );
  } catch {
    // The shared style table is optional until its SQL has been run.
  }
}
