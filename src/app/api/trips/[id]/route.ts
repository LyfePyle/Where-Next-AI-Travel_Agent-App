import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import {
  normalizeTripStopsFromRow,
  serializeStopsForDb,
  prepareStopsForSave,
  nightsAdjustedNote,
} from "@/lib/trip-stops";
import { refreshChangedStopPreviews } from "@/lib/refresh-stop-preview";
import { normalizeFromSavedTrips, normalizeFromTrips } from "@/lib/trip-normalize";
import { tripDestinationSummary, tripEndDate, tripStartDate } from "@/types/trip";
import type { TripStop } from "@/types/trip";
import "@/lib/land-crossing-server";
import { isMissingColumnError, isTravelScope, parseStoredLegs, tripContextColumns } from "@/lib/trip-context";
import { settleReturnStop } from "@/lib/return-city";

/** @deprecated import from @/lib/trip-normalize */
export type { NormalizedTrip } from "@/lib/trip-normalize";

function intInRange(value: unknown, min: number, max: number): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(n)) return null;
  const rounded = Math.round(n);
  if (rounded < min || rounded > max) return null;
  return rounded;
}

async function supabaseServer() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get: (n) => cookieStore.get(n)?.value,
        set: (n, v, o) => cookieStore.set({ name: n, value: v, ...o }),
        remove: (n, o) => cookieStore.set({ name: n, value: "", ...o }),
      },
    }
  );
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await supabaseServer();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: existing, error: fetchError } = await supabase
    .from("trips")
    .select("id, user_id, adults, kids, stops, suggestions, vibe, budget_amount, destination, start_date, end_date, legs, preferences, origin_city, origin_lat, origin_lng, origin_country")
    .eq("id", id)
    .single();

  if (fetchError || !existing) {
    return NextResponse.json({ error: "Trip not found" }, { status: 404 });
  }

  if (existing.user_id !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: {
    title?: unknown;
    stops?: unknown;
    adults?: unknown;
    kids?: unknown;
    budget_amount?: unknown;
    origin_city?: unknown;
    origin_lat?: unknown;
    origin_lng?: unknown;
    origin_country?: unknown;
    travel_scope?: unknown;
    legs?: unknown;
    preferences?: unknown;
    recordUndo?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};

  if (body.title !== undefined) {
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title) {
      return NextResponse.json({ error: "Title cannot be empty" }, { status: 400 });
    }
    updates.title = title;
  }

  if (body.stops !== undefined) {
    if (!Array.isArray(body.stops)) {
      return NextResponse.json({ error: "stops must be an array" }, { status: 400 });
    }

    const incoming = serializeStopsForDb(body.stops as TripStop[]);
    if (!incoming?.length) {
      return NextResponse.json(
        { error: "At least one valid stop is required" },
        { status: 400 }
      );
    }

    const settled = settleReturnStop(
      incoming,
      tripStartDate(incoming) || String(existing.start_date ?? "")
    );
    const serialized = serializeStopsForDb(settled.stops);
    if (!serialized?.length) {
      return NextResponse.json(
        { error: "At least one valid stop is required" },
        { status: 400 }
      );
    }

    const prepared = prepareStopsForSave(serialized);
    if (!prepared.ok || !prepared.stops) {
      return NextResponse.json(
        { error: prepared.errors._form ?? "Invalid stops", details: prepared.errors },
        { status: 400 }
      );
    }

    updates.stops = prepared.stops;
    const beforeStops = normalizeTripStopsFromRow({
      stops: existing.stops,
      destination: typeof existing.destination === "string" ? existing.destination : null,
      start_date: typeof existing.start_date === "string" ? existing.start_date : null,
      end_date: typeof existing.end_date === "string" ? existing.end_date : null,
    });
    const adjustedNote = nightsAdjustedNote(beforeStops, prepared.stops);
    if (adjustedNote) {
      const prefs =
        updates.preferences && typeof updates.preferences === "object"
          ? { ...(updates.preferences as Record<string, unknown>) }
          : existing.preferences && typeof existing.preferences === "object"
            ? { ...(existing.preferences as Record<string, unknown>) }
            : {};
      updates.preferences = { ...prefs, nightsAdjustedNote: adjustedNote };
    }
    if (settled.returnFrom) {
      const prefs =
        updates.preferences && typeof updates.preferences === "object"
          ? { ...(updates.preferences as Record<string, unknown>) }
          : existing.preferences && typeof existing.preferences === "object"
            ? { ...(existing.preferences as Record<string, unknown>) }
            : {};
      updates.preferences = { ...prefs, returnFrom: settled.returnFrom };
      Object.assign(
        updates,
        tripContextColumns({
          origin: existing.origin_city
            ? {
                city: String(existing.origin_city),
                lat: typeof existing.origin_lat === "number" ? existing.origin_lat : null,
                lng: typeof existing.origin_lng === "number" ? existing.origin_lng : null,
                country: typeof existing.origin_country === "string" ? existing.origin_country : null,
              }
            : null,
          stops: prepared.stops,
          returnFrom: settled.returnFrom,
        })
      );
    }
    updates.destination = tripDestinationSummary(prepared.stops);
    try {
      const refreshed = await refreshChangedStopPreviews(
        normalizeTripStopsFromRow({ stops: existing.stops }),
        prepared.stops,
        existing.suggestions,
        {
          vibe: typeof existing.vibe === "string" ? existing.vibe : undefined,
          budgetAmount:
            typeof existing.budget_amount === "number" ? existing.budget_amount : undefined,
        }
      );
      if (refreshed) updates.suggestions = refreshed;
    } catch (err) {
      console.error("stop preview refresh failed:", err);
    }
    updates.start_date = tripStartDate(prepared.stops) || null;
    updates.end_date = tripEndDate(prepared.stops) || null;
    if (body.recordUndo === true) {
      updates.undo_snapshot = {
        source: "manual",
        stops: normalizeTripStopsFromRow({ stops: existing.stops }),
        suggestions: existing.suggestions,
        destination: existing.destination ?? null,
        start_date: existing.start_date ?? null,
        end_date: existing.end_date ?? null,
        legs: existing.legs ?? null,
      };
      updates.undo_expires_at = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    }
  }

  if (body.adults !== undefined) {
    const adults = intInRange(body.adults, 1, 20);
    if (adults == null) {
      return NextResponse.json({ error: "Adults must be between 1 and 20" }, { status: 400 });
    }
    updates.adults = adults;
  }

  if (body.kids !== undefined) {
    const kids = intInRange(body.kids, 0, 20);
    if (kids == null) {
      return NextResponse.json({ error: "Children must be between 0 and 20" }, { status: 400 });
    }
    updates.kids = kids;
  }

  if (body.adults !== undefined || body.kids !== undefined) {
    const adults = Number(updates.adults ?? existing.adults ?? 1);
    const kids = Number(updates.kids ?? existing.kids ?? 0);
    updates.travelers = adults + kids;
  }

  if (body.origin_city !== undefined) {
    if (body.origin_city === null) updates.origin_city = null;
    else if (typeof body.origin_city === "string" && body.origin_city.trim()) {
      updates.origin_city = body.origin_city.trim();
    } else {
      return NextResponse.json({ error: "Home city must be text" }, { status: 400 });
    }
  }

  if (body.origin_country !== undefined) {
    updates.origin_country =
      typeof body.origin_country === "string" && body.origin_country.trim()
        ? body.origin_country.trim()
        : null;
  }

  if (body.origin_lat !== undefined) {
    updates.origin_lat = typeof body.origin_lat === "number" && Number.isFinite(body.origin_lat) ? body.origin_lat : null;
  }
  if (body.origin_lng !== undefined) {
    updates.origin_lng = typeof body.origin_lng === "number" && Number.isFinite(body.origin_lng) ? body.origin_lng : null;
  }

  if (body.travel_scope !== undefined) {
    if (body.travel_scope === null) updates.travel_scope = null;
    else if (isTravelScope(body.travel_scope)) updates.travel_scope = body.travel_scope;
    else return NextResponse.json({ error: "Unknown trip type" }, { status: 400 });
  }

  if (body.preferences !== undefined) {
    if (!body.preferences || typeof body.preferences !== "object" || Array.isArray(body.preferences)) {
      return NextResponse.json({ error: "Preferences must be an object" }, { status: 400 });
    }
    updates.preferences = body.preferences;
  }

  if (body.legs !== undefined) {
    if (!Array.isArray(body.legs)) {
      return NextResponse.json({ error: "legs must be a list" }, { status: 400 });
    }
    const legs = parseStoredLegs(body.legs);
    if (!legs || legs.length !== body.legs.length) {
      return NextResponse.json({ error: "A travel leg is missing a mode" }, { status: 400 });
    }
    updates.legs = legs;
  }

  if (body.budget_amount !== undefined) {
    if (body.budget_amount === null || body.budget_amount === "") {
      updates.budget_amount = null;
    } else {
      const budget = intInRange(body.budget_amount, 0, 10_000_000);
      if (budget == null) {
        return NextResponse.json({ error: "Budget must be a number" }, { status: 400 });
      }
      updates.budget_amount = budget;
    }
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
  }

  const { data: updated, error: updateError } = await supabase
    .from("trips")
    .update(updates)
    .eq("id", id)
    .eq("user_id", user.id)
    .select("*")
    .single();

  if (updateError || !updated) {
    console.error("PATCH /api/trips/[id] failed:", updateError);
    if (isMissingColumnError(updateError)) {
      return NextResponse.json(
        { error: "Run the trip context SQL, then try this again.", pendingSql: true },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Failed to update trip" }, { status: 500 });
  }

  return NextResponse.json({
    trip: normalizeFromTrips(updated),
    undoAvailable: body.recordUndo === true,
    undoExpiresAt: updates.undo_expires_at ?? null,
  });
}

export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await supabaseServer();

  // Prefer `trips` (POST /api/trips/save) then legacy `saved_trips`
  const { data: tripData, error: tripError } = await supabase
    .from("trips")
    .select("*")
    .eq("id", id)
    .single();

  if (!tripError && tripData) {
    return NextResponse.json({
      trip: normalizeFromTrips(tripData),
    });
  }

  const { data: savedData, error: savedError } = await supabase
    .from("saved_trips")
    .select("*")
    .eq("id", id)
    .single();

  if (savedError || !savedData) {
    return NextResponse.json({ error: "Trip not found" }, { status: 404 });
  }

  return NextResponse.json({
    trip: normalizeFromSavedTrips(savedData),
  });
}
