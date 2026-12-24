'use client';

/**
 * Travel command center for one saved trip — /my-trip/[id]
 */

import { useState, Suspense, useCallback, useEffect, useRef, type CSSProperties } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import BookingsTab from '@/components/trip-hub/BookingsTab';
import {
  parseStoredSuggestions,
} from '@/lib/trip-preview';
import { itineraryDaysForStop } from '@/lib/trip-day-count';
import { chainStopsFromNights, daysUntilTrip, deriveNightsFromStop, formatTripDate, nightsAdjustedNote as nightsAdjustedCopy, nightsBetween, normalizeTripStopsFromRow, prepareStopsForSave, serializeStopsForDb, tripKnownNights } from '@/lib/trip-stops';
import { applyDurationNights, applyStopNights, applyTypedTripDays, evenSplitNights } from '@/lib/split-stop-nights';
import DateRangePicker from '@/components/DateRangePicker';
import type { AppliedDates, FlexibleLength } from '@/lib/date-range';
import { useToast, ToastContainer } from '@/hooks/useToast';
import TripHubStopsSection from '@/components/trip-hub/TripHubStopsSection';
import TripChatPanel, { tripAssistantExample } from '@/components/trip-hub/TripChatPanel';
import TripItineraryTab from '@/components/trip-hub/TripItineraryTab';
import TripBudgetTab from '@/components/trip-hub/TripBudgetTab';
import TripRouteMap from '@/components/trip-hub/TripRouteMap';
import TripWhatsNext, { TripMonthWeather } from '@/components/trip-hub/TripWhatsNext';
import { hotelsAloneUsd, tripPlanCosts } from '@/lib/hotel-budget-note';
import {
  budgetFitState,
  mergeStayTierPreference,
  shortenStopsToNights,
} from '@/lib/budget-fit';
import BudgetFitBanner from '@/components/trip-hub/BudgetFitBanner';
import { forgetStops, rememberedStops, rememberStops, stopsFingerprint } from '@/lib/remember-stops';
import TripGettingThere from '@/components/trip-hub/TripGettingThere';
import { legWithMode, resolveTripContext, type HomePlace, type TravelMode, type TripContext } from '@/lib/trip-context';
import { ensureLandCrossings } from '@/lib/ensure-land-crossings';
import { installFlightableCities, type FlightableCity } from '@/lib/nearest-airport';
import { flyHomeAirportCity } from '@/lib/island-places';
import { flyHomeNote, returnCityFromTrip } from '@/lib/return-city';
import { useTripEditState } from '@/components/trip-hub/useTripEditState';
import type { ChatMessageRow } from '@/app/api/trips/[id]/chat/route';
import type { TripStop } from '@/types/trip';

export type { TripStop };

export interface Trip {
  id: string;
  title: string;
  destination: string;
  start_date: string;
  end_date: string;
  adults: number;
  kids?: number;
  budget_amount?: number;
  vibe?: string;
  stops?: TripStop[];
  /** Persisted AI preview blob from trips.suggestions */
  suggestions?: unknown;
  origin_city?: string | null;
  origin_lat?: number | null;
  origin_lng?: number | null;
  origin_country?: string | null;
  travel_scope?: string | null;
  legs?: unknown;
  preferences?: unknown;
  status: string;
  created_at: string;
  user_id?: string;
}

export interface Booking {
  id: string;
  trip_id: string;
  status: string;
  confirmed_at?: string;
  total_amount?: number;
  total_amount_cents?: number;
  currency?: string;
  stripe_session_id?: string;
  traveler_name?: string;
  traveler_email?: string;
}

type TabId = 'overview' | 'bookings' | 'itinerary' | 'budget';

function resolveTab(value: string | null): TabId {
  if (value === 'book' || value === 'documents' || value === 'bookings') return 'bookings';
  if (value === 'itinerary' || value === 'budget' || value === 'overview') return value;
  return 'overview';
}

interface TripHubProps {
  trip: Trip;
  booking?: Booking | null;
  chatMessages?: ChatMessageRow[];
  undoAvailable?: boolean;
  undoExpiresAt?: string | null;
  flightableCities?: FlightableCity[];
}

function fmt(d: string, opts?: Intl.DateTimeFormatOptions) {
  if (!d) return '—';
  try {
    return formatTripDate(d, opts ?? {
      day: 'numeric', month: 'long', year: 'numeric',
    });
  } catch {
    return d;
  }
}

function fmtShort(d: string) {
  return fmt(d, { day: 'numeric', month: 'short' });
}

function headerDateSpan(start?: string | null, end?: string | null): string {
  if (!start) return 'Dates not set';
  const startLabel = formatTripDate(start, { month: 'short', day: 'numeric' }, 'en-US');
  if (!end) return startLabel;
  const startDate = new Date(`${start}T12:00:00`);
  const endDate = new Date(`${end}T12:00:00`);
  if (
    startDate.getFullYear() === endDate.getFullYear() &&
    startDate.getMonth() === endDate.getMonth()
  ) {
    return `${startLabel}–${endDate.getDate()}`;
  }
  const endLabel = formatTripDate(end, { month: 'short', day: 'numeric' }, 'en-US');
  return `${startLabel}–${endLabel}`;
}

const TABS: { id: TabId; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'itinerary', label: 'Itinerary' },
  { id: 'bookings', label: 'Bookings' },
  { id: 'budget', label: 'Budget' },
];

function TripHubContent({
  trip,
  chatMessages = [],
  undoAvailable = false,
  undoExpiresAt = null,
  flightableCities,
}: TripHubProps) {
  if (flightableCities?.length) installFlightableCities(flightableCities);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toasts, addToast, removeToast } = useToast();
  const tabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<TabId>(resolveTab(tabParam));
  useEffect(() => {
    if (tabParam) setActiveTab(resolveTab(tabParam));
  }, [tabParam]);
  const [isSaving, setIsSaving] = useState(false);
  const [nightsInput, setNightsInput] = useState('');
  const [draftFlexibleMonths, setDraftFlexibleMonths] = useState<string[]>([]);
  const [draftFlexibleLength, setDraftFlexibleLength] = useState<FlexibleLength | null>(null);
  const [draftAdults, setDraftAdults] = useState(trip.adults ?? 1);
  const [draftKids, setDraftKids] = useState(trip.kids ?? 0);
  const [draftBudget, setDraftBudget] = useState(
    trip.budget_amount != null ? String(Math.round(Number(trip.budget_amount))) : ''
  );
  const [fitBusy, setFitBusy] = useState(false);
  const [itineraryNotice, setItineraryNotice] = useState<string | null>(null);
  const storedNightsNote =
    trip.preferences && typeof trip.preferences === 'object'
      ? (trip.preferences as Record<string, unknown>).nightsAdjustedNote
      : null;
  const nightsNoteKey = `wn-nights-note:${trip.id}`;
  const [nightsAdjustedNote, setNightsAdjustedNote] = useState<string | null>(
    typeof storedNightsNote === 'string' && storedNightsNote.trim() ? storedNightsNote : null
  );
  const clearedNightsNote = useRef(false);
  useEffect(() => {
    const stored =
      typeof storedNightsNote === 'string' && storedNightsNote.trim() ? storedNightsNote : null;
    const remembered = typeof window !== 'undefined' ? sessionStorage.getItem(nightsNoteKey) : null;
    const next = stored || remembered;
    if (!next) return;
    setNightsAdjustedNote(next);
    sessionStorage.setItem(nightsNoteKey, next);
    const forget = window.setTimeout(() => sessionStorage.removeItem(nightsNoteKey), 2000);
    return () => window.clearTimeout(forget);
  }, [nightsNoteKey, storedNightsNote]);
  const [confirmingStopId, setConfirmingStopId] = useState<string | null>(null);
  const [travelContext, setTravelContext] = useState<TripContext | null>(null);
  const [travelSaving, setTravelSaving] = useState(false);
  const [canUndo, setCanUndo] = useState(undoAvailable);
  const inferredRef = useRef(false);

  const serverStops: TripStop[] = normalizeTripStopsFromRow({
    destination: trip.destination,
    title: trip.title,
    start_date: trip.start_date,
    end_date: trip.end_date,
    stops: trip.stops,
  });
  const [stopsOverride, setStopsOverride] = useState<TripStop[] | null>(null);
  const [restoredLegs, setRestoredLegs] = useState<unknown[] | null>(null);
  const serverKey = stopsFingerprint(serverStops);
  useEffect(() => {
    if (stopsOverride) {
      if (stopsFingerprint(stopsOverride) === serverKey) {
        forgetStops(trip.id);
        setStopsOverride(null);
      }
      return;
    }
    const remembered = rememberedStops(trip.id, serverKey);
    if (remembered) {
      setStopsOverride(remembered);
      setCanUndo(true);
    }
  }, [serverKey, stopsOverride, trip.id]);
  const stops = stopsOverride ?? serverStops;
  useEffect(() => {
    if (restoredLegs == null) return;
    const serverLegs = Array.isArray(trip.legs) ? trip.legs : [];
    if (JSON.stringify(serverLegs) === JSON.stringify(restoredLegs)) setRestoredLegs(null);
  }, [trip.legs, restoredLegs]);
  const stopsRef = useRef(stops);
  stopsRef.current = stops;

  const {
    isEditing,
    draftTitle,
    setDraftTitle,
    draftTripStart,
    draftStops,
    saveError,
    setSaveError,
    validationErrors,
    setValidationErrors,
    enterEdit,
    cancelEdit,
    finishSave,
    handleTripStartChange,
    handleDraftStopsChange,
  } = useTripEditState(trip.title || trip.destination, stops, trip.start_date);

  const planCosts = tripPlanCosts({
    stops,
    suggestions: trip.suggestions,
    travelers: (trip.adults ?? 1) + (trip.kids ?? 0),
    preferences: trip.preferences,
    origin: trip.origin_city,
    returnFrom: returnCityFromTrip({ preferences: trip.preferences, stops }),
  });
  const { overview: tripOverview, stopPreviews } = parseStoredSuggestions(planCosts.fitted);

  const patchTrip = useCallback(
    async (body: Record<string, unknown>) => {
      const response = await fetch(`/api/trips/${trip.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to save changes. Your trip was not changed.');
      }
    },
    [trip.id]
  );

  const openDetails = useCallback(() => {
    const prepared = prepareStopsForSave(stops);
    const known = tripKnownNights(prepared.ok && prepared.stops ? prepared.stops : stops);
    setNightsInput(known != null && known > 0 ? String(known) : '');
    setDraftFlexibleMonths([]);
    setDraftFlexibleLength(null);
    setDraftAdults(trip.adults ?? 1);
    setDraftKids(trip.kids ?? 0);
    setDraftBudget(
      trip.budget_amount != null ? String(Math.round(Number(trip.budget_amount))) : ''
    );
    enterEdit();
  }, [enterEdit, stops, trip.adults, trip.kids, trip.budget_amount]);

  const applyNightsDraft = useCallback(
    (nightsValue: string, start: string) => {
      setNightsInput(nightsValue);
      const n = parseInt(nightsValue, 10);
      if (!Number.isFinite(n) || n < 1 || n > 60) return;
      const next = start
        ? applyStopNights(draftStops, evenSplitNights(n, draftStops.length), start)
        : applyDurationNights(draftStops, n);
      handleDraftStopsChange(next);
    },
    [draftStops, handleDraftStopsChange]
  );

  const commitDates = useCallback(
    (next: AppliedDates) => {
      setDraftFlexibleMonths(next.flexibleMonths);
      setDraftFlexibleLength(next.flexibleLength);
      if (next.startDate && next.endDate && next.nights && next.nights >= 1) {
        handleTripStartChange(next.startDate);
        applyNightsDraft(String(next.nights), next.startDate);
        return;
      }
      const parsed = parseInt(nightsInput, 10);
      const n =
        next.nights && next.nights >= 1
          ? next.nights
          : Number.isFinite(parsed) && parsed >= 1
            ? parsed
            : 3;
      handleTripStartChange('');
      const cleared = applyDurationNights(draftStops, n).map((stop) => ({
        ...stop,
        startDate: '',
        endDate: '',
      }));
      handleDraftStopsChange(cleared);
      setNightsInput(String(n));
    },
    [applyNightsDraft, draftStops, handleDraftStopsChange, handleTripStartChange, nightsInput]
  );

  const handleSave = useCallback(async () => {
    const title = draftTitle.trim();
    if (!title) {
      setValidationErrors({ _form: 'Trip title cannot be empty.' });
      return;
    }

    const adults = Math.min(20, Math.max(1, Math.round(draftAdults) || 1));
    const kids = Math.min(20, Math.max(0, Math.round(draftKids) || 0));
    const budgetRaw = draftBudget.trim();
    const budgetAmount = budgetRaw === '' ? null : Math.round(Number(budgetRaw));
    if (budgetAmount != null && (!Number.isFinite(budgetAmount) || budgetAmount < 0)) {
      setValidationErrors({ _form: 'Budget must be a number.' });
      return;
    }

    const typedNights = parseInt(nightsInput, 10);
    const repairedDraft = prepareStopsForSave(draftStops);
    if (!repairedDraft.ok || !repairedDraft.stops) {
      setValidationErrors(repairedDraft.errors);
      return;
    }
    let working = repairedDraft.stops;
    if (Number.isFinite(typedNights) && typedNights >= 1) {
      const current = working.reduce((sum, stop) => sum + (stop.nights ?? 0), 0);
      if (current !== typedNights) {
        working = draftTripStart
          ? applyStopNights(working, evenSplitNights(typedNights, working.length), draftTripStart)
          : applyDurationNights(working, typedNights);
      }
    }

    const chained = draftTripStart.trim()
      ? chainStopsFromNights(working, draftTripStart)
      : working;
    if (draftTripStart.trim() && !chained) {
      setValidationErrors({
        _form: 'Could not build trip dates — check start date and stops.',
      });
      return;
    }

    const stopsToSave = chained ?? working;
    const prepared = prepareStopsForSave(stopsToSave);
    setValidationErrors(prepared.errors);
    if (!prepared.ok || !prepared.stops) return;

    const serialized = serializeStopsForDb(prepared.stops);
    if (!serialized) {
      setValidationErrors({ _form: 'Could not save stops — check each destination.' });
      return;
    }

    const previousNights = tripKnownNights(stops);
    const nextNights = tripKnownNights(prepared.stops);

    setIsSaving(true);
    setSaveError(null);
    try {
      await patchTrip({
        title,
        stops: serialized,
        adults,
        kids,
        budget_amount: budgetAmount,
      });

      const adjusted = nightsAdjustedCopy(stops, prepared.stops);
      if (adjusted) {
        setNightsAdjustedNote(adjusted);
        sessionStorage.setItem(nightsNoteKey, adjusted);
        clearedNightsNote.current = false;
      }

      if (nextNights != null && nextNights > 0 && nextNights !== previousNights) {
        const res = await fetch(`/api/trips/${trip.id}/itinerary`);
        const data = await res.json().catch(() => null);
        const dayCount = Array.isArray(data?.days) ? data.days.length : 0;
        const expectedDays = stopsToSave.reduce(
          (sum, stop, index) =>
            sum + itineraryDaysForStop(deriveNightsFromStop(stop), index === stopsToSave.length - 1),
          0
        );
        if (dayCount > 0 && dayCount !== expectedDays) {
          setItineraryNotice(
            `Your itinerary still has ${dayCount} day${dayCount === 1 ? '' : 's'}. Open Itinerary and generate it again so it matches ${nextNights} night${nextNights === 1 ? '' : 's'}.`
          );
        } else {
          setItineraryNotice(null);
        }
      }

      finishSave();
      addToast('Trip updated', { variant: 'success' });
      router.refresh();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Network error — your trip was not changed.');
    } finally {
      setIsSaving(false);
    }
  }, [
    draftAdults,
    draftBudget,
    draftKids,
    draftStops,
    draftTripStart,
    draftTitle,
    nightsInput,
    nightsNoteKey,
    trip.id,
    stops,
    finishSave,
    addToast,
    patchTrip,
    router,
    setValidationErrors,
    setSaveError,
  ]);

  const undoChange = useCallback(async () => {
    const response = await fetch(`/api/trips/${trip.id}/chat/undo`, { method: 'POST' });
    const body = (await response.json().catch(() => null)) as {
      trip?: { stops?: TripStop[]; legs?: unknown };
    } | null;
    if (!response.ok) {
      addToast('Could not undo that.', { variant: 'error' });
      return;
    }
    if (body?.trip?.stops?.length) {
      setStopsOverride(body.trip.stops);
      rememberStops(trip.id, body.trip.stops);
      setRestoredLegs(Array.isArray(body.trip.legs) ? body.trip.legs : []);
    }
    setCanUndo(false);
    router.refresh();
  }, [addToast, router, trip.id]);

  const saveStopsOnly = useCallback(
    async (nextStops: TripStop[], options?: { quiet?: boolean; recordUndo?: boolean; recalculateLegs?: boolean }) => {
      const prepared = prepareStopsForSave(nextStops);
      if (!prepared.ok || !prepared.stops) {
        throw new Error(prepared.errors._form || 'Could not save this stop.');
      }
      const serialized = serializeStopsForDb(prepared.stops);
      if (!serialized) {
        throw new Error('Could not save this stop.');
      }
      setSaveError(null);
      await patchTrip({
        stops: serialized,
        ...(options?.recordUndo ? { recordUndo: true } : {}),
        ...(options?.recalculateLegs ? { legs: [] } : {}),
      });
      setStopsOverride(nextStops);
      rememberStops(trip.id, nextStops);
      const adjusted = nightsAdjustedCopy(stops, prepared.stops);
      if (adjusted) {
        setNightsAdjustedNote(adjusted);
        sessionStorage.setItem(`wn-nights-note:${trip.id}`, adjusted);
        clearedNightsNote.current = false;
      }
      if (options?.recordUndo) {
        setCanUndo(true);
        addToast('Trip updated', {
          variant: 'success',
          durationMs: 10000,
          actionLabel: 'Undo',
          onAction: () => {
            void undoChange();
          },
        });
      } else if (!options?.quiet) {
        addToast('Trip updated', { variant: 'success' });
      }
      router.refresh();
    },
    [addToast, patchTrip, router, setSaveError, stops, trip.id, undoChange]
  );

  useEffect(() => {
    if (inferredRef.current || isEditing) return;
    if (tripKnownNights(stopsRef.current) != null) return;
    let cancelled = false;
    inferredRef.current = true;
    (async () => {
      try {
        const res = await fetch(`/api/trips/${trip.id}/itinerary`);
        const data = await res.json().catch(() => null);
        const dayCount = Array.isArray(data?.days) ? data.days.length : 0;
        if (cancelled || dayCount < 1 || tripKnownNights(stopsRef.current) != null) {
          inferredRef.current = false;
          return;
        }
        await saveStopsOnly(applyTypedTripDays(stopsRef.current, dayCount), { quiet: true });
      } catch {
        inferredRef.current = false;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isEditing, saveStopsOnly, trip.id]);

  const stopsIdentity = stops
    .map((stop) => `${stop.id}:${stop.city ?? ''}:${stop.country ?? ''}:${stop.destination}`)
    .join('|');
  const travelLocalRange = tripOverview.tripType === 'stay-local' ? tripOverview.localRange ?? null : null;

  useEffect(() => {
    let cancelled = false;
    const stopsNow = stopsRef.current;
    void ensureLandCrossings([
      { lat: trip.origin_lat, lng: trip.origin_lng },
      ...stopsNow.map((stop) => ({ lat: stop.lat, lng: stop.lng })),
    ]).finally(() => {
      if (cancelled) return;
      setTravelContext(
        resolveTripContext({
          originLabel: trip.origin_city?.trim() || tripOverview.from || '',
          originCountry: trip.origin_country || tripOverview.originCountry || null,
          originLat: trip.origin_lat,
          originLng: trip.origin_lng,
          stops: stopsRef.current,
          localRange: travelLocalRange,
          storedLegs:
            restoredLegs ??
            (stopsOverride &&
            stopsOverride.map((stop) => stop.id).join('|') !== serverStops.map((stop) => stop.id).join('|')
              ? []
              : trip.legs),
          returnFrom: returnCityFromTrip({ preferences: trip.preferences, stops: stopsNow }),
        })
      );
    });
    return () => {
      cancelled = true;
    };
  }, [
    trip.id,
    trip.origin_city,
    trip.origin_country,
    trip.origin_lat,
    trip.origin_lng,
    trip.legs,
    tripOverview.from,
    tripOverview.originCountry,
    travelLocalRange,
    stopsIdentity,
    stopsOverride,
    restoredLegs,
  ]);

  const saveTravel = useCallback(
    async (body: Record<string, unknown>, next: TripContext) => {
      const previous = travelContext;
      setTravelContext(next);
      setTravelSaving(true);
      try {
        await patchTrip(body);
        router.refresh();
      } catch (err) {
        if (previous) setTravelContext(previous);
        addToast(err instanceof Error ? err.message : 'Could not save how you get there.', { variant: 'error' });
      } finally {
        setTravelSaving(false);
      }
    },
    [addToast, patchTrip, router, travelContext]
  );

  const changeTravelMode = useCallback(
    (legId: string, mode: TravelMode) => {
      if (!travelContext) return;
      const legs = travelContext.legs.map((leg) => (leg.id === legId ? legWithMode(leg, mode) : leg));
      void saveTravel(
        {
          legs,
          travel_scope: travelContext.scope,
          origin_city: travelContext.originLabel || null,
          origin_country: travelContext.originCountry,
        },
        { ...travelContext, legs }
      );
    },
    [saveTravel, travelContext]
  );

  const changeTravelOrigin = useCallback(
    (place: HomePlace) => {
      void ensureLandCrossings([
        { lat: place.lat, lng: place.lng },
        ...stopsRef.current.map((stop) => ({ lat: stop.lat, lng: stop.lng })),
      ]).finally(() => {
      const next = resolveTripContext({
        originLabel: place.city,
        originCountry: place.country,
        originLat: place.lat,
        originLng: place.lng,
        stops: stopsRef.current,
        localRange: travelLocalRange,
        storedLegs: travelContext?.legs,
        returnFrom: returnCityFromTrip({ preferences: trip.preferences, stops: stopsRef.current }),
      });
      void saveTravel(
        {
          origin_city: place.city,
          origin_lat: place.lat,
          origin_lng: place.lng,
          origin_country: next.originCountry,
          travel_scope: next.scope,
          legs: next.legs,
        },
        next
      );
      });
    },
    [saveTravel, travelContext?.legs, travelLocalRange]
  );

  const displayStops = isEditing ? draftStops : stops;
  const returnFrom = returnCityFromTrip({ preferences: trip.preferences, stops: displayStops });

  useEffect(() => {
    if (!nightsAdjustedNote || clearedNightsNote.current || activeTab !== 'overview') return;
    clearedNightsNote.current = true;
    const prefs =
      trip.preferences && typeof trip.preferences === 'object'
        ? { ...(trip.preferences as Record<string, unknown>) }
        : {};
    delete prefs.nightsAdjustedNote;
    void patchTrip({ preferences: prefs }).catch(() => {
      clearedNightsNote.current = false;
    });
  }, [activeTab, nightsAdjustedNote, patchTrip, trip.preferences]);
  const displayTitle = isEditing ? draftTitle : trip.title || trip.destination;
  const displayStart = isEditing ? draftTripStart || trip.start_date : stops[0]?.startDate || trip.start_date;
  const displayEnd = isEditing
    ? draftStops[draftStops.length - 1]?.endDate || trip.end_date
    : stops[stops.length - 1]?.endDate || trip.end_date;

  const calendarNights = nightsBetween(displayStart, displayEnd);
  const storedNights = tripKnownNights(displayStops);
  const totalNights = calendarNights > 0 ? calendarNights : storedNights ?? 0;
  const adults = trip.adults ?? 1;
  const kids = trip.kids ?? 0;
  const countdownDays = trip.start_date ? daysUntilTrip(trip.start_date) : null;
  const weatherPlaces = displayStops
    .map((stop) => ({
      city: stop.city?.trim() || stop.destination.split(',')[0]?.trim() || '',
      country: stop.country?.trim(),
      startDate: stop.startDate || trip.start_date,
    }))
    .filter((place) => place.city);
  const livePlan = tripPlanCosts({
    stops: displayStops,
    suggestions: trip.suggestions,
    travelers: adults + kids,
    preferences: trip.preferences,
    origin: trip.origin_city,
    returnFrom: returnCityFromTrip({ preferences: trip.preferences, stops: displayStops }),
  });
  const hotelEstimate = hotelsAloneUsd(displayStops, livePlan.fitted) ?? livePlan.breakdown.stays;
  const flightEstimate = livePlan.breakdown.flights;
  const fitState = budgetFitState({
    budget: trip.budget_amount,
    stops: displayStops,
    travelers: adults + kids,
    flightsUsd: flightEstimate,
    stayTier: livePlan.stayTier,
    origin: trip.origin_city,
    returnFrom: returnCityFromTrip({ preferences: trip.preferences, stops: displayStops }),
  });
  async function applyBudgetFix(kind: 'raise' | 'shorten' | 'stays') {
    if (!fitState) return;
    setFitBusy(true);
    try {
      if (kind === 'raise') {
        await patchTrip({ budget_amount: fitState.raiseTo });
      } else if (kind === 'shorten' && fitState.shortenToNights != null) {
        await saveStopsOnly(shortenStopsToNights(displayStops, fitState.shortenToNights), {
          recordUndo: true,
        });
      } else if (kind === 'stays') {
        await patchTrip({ preferences: mergeStayTierPreference(trip.preferences, 'budget') });
      }
      router.refresh();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not update this plan.');
    } finally {
      setFitBusy(false);
    }
  }
  const metaLine = [
    headerDateSpan(displayStart, displayEnd),
    totalNights > 0 ? `${totalNights} night${totalNights === 1 ? '' : 's'}` : null,
    `${adults} adult${adults === 1 ? '' : 's'}`,
    kids > 0 ? `${kids} ${kids === 1 ? 'child' : 'children'}` : null,
    trip.budget_amount ? `$${Number(trip.budget_amount).toLocaleString('en-US')}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const countdownLabel =
    countdownDays === null || countdownDays < 0
      ? null
      : countdownDays === 0
        ? 'Today'
        : countdownDays === 1
          ? '1 day to go'
          : `${countdownDays} days to go`;

  return (
    <div
      className="trip-hub-page min-h-screen overflow-x-clip"
      style={{
        background: '#F5F0E8',
        color: '#1C1917',
      }}
    >
      <header className="px-4 sm:px-6 pt-4 pb-3">
        <div className="max-w-[1440px] mx-auto">
          <Link
            href="/dashboard"
            className="wn-btn-text mb-2 no-underline"
          >
            ← My trips
          </Link>
          {isEditing ? (
            <input
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              aria-label="Trip title"
              className="w-full text-[1.7rem] bg-white border border-[#EAE3D5] rounded-lg text-[#1C1917] px-3 py-1.5"
              style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
            />
          ) : (
            <h1
              className="m-0 overflow-hidden text-ellipsis whitespace-nowrap font-serif font-normal leading-tight"
              style={{ fontSize: 'clamp(1.35rem, 2.2vw, 1.9rem)' }}
              title={displayTitle}
            >
              {displayTitle}
            </h1>
          )}

          {!isEditing ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-[#44403C]">
              <span>{metaLine}</span>
              <button
                type="button"
                onClick={openDetails}
                className="wn-btn"
              >
                Edit
              </button>
              {countdownLabel && <span className="text-[#78716C]">{countdownLabel}</span>}
            </div>
          ) : (
            <div className="mt-3">
              <div className="flex gap-3 flex-wrap items-end">
                <TripDetailsFields
                  start={draftTripStart}
                  end={draftStops[draftStops.length - 1]?.endDate || ''}
                  nights={nightsInput}
                  flexibleMonths={draftFlexibleMonths}
                  flexibleLength={draftFlexibleLength}
                  adults={draftAdults}
                  kids={draftKids}
                  budget={draftBudget}
                  onDates={commitDates}
                  onNights={(value) => applyNightsDraft(value, draftTripStart)}
                  onAdults={setDraftAdults}
                  onKids={setDraftKids}
                  onBudget={setDraftBudget}
                />
              </div>
              {displayStops.length > 1 && (
                <p className="text-xs text-[#78716C] mt-2 mb-0">
                  Nights are split across your stops. Move them in the stop editor below.
                </p>
              )}
              <div className="flex gap-2 mt-3">
                <button
                  type="button"
                  onClick={cancelEdit}
                  disabled={isSaving}
                  className="wn-btn-outline disabled:cursor-not-allowed"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving}
                  className="wn-btn disabled:opacity-70 disabled:cursor-not-allowed"
                >
                  {isSaving ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </div>
          )}
          {itineraryNotice && (
            <p className="text-sm text-[#92400E] mt-3 mb-0">{itineraryNotice}</p>
          )}
          {saveError && (
            <div className="text-sm text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2.5 mt-3">
              {saveError}
            </div>
          )}
        </div>
      </header>

      <div className="sticky top-14 z-30 bg-[#F5F0E8]/95 backdrop-blur-md border-b border-[#EAE3D5]">
        <div className="max-w-[1440px] mx-auto flex flex-nowrap gap-1 overflow-x-auto px-4 py-2 pr-16 sm:px-6 lg:pr-6">
          {TABS.map((tab) => {
            const isTabActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-current={isTabActive ? 'page' : undefined}
                className="wn-hub-tab touch-manipulation"
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <style>{`
        @media (min-width: 1024px) {
          .trip-hub-grid { grid-template-columns: minmax(0, 1fr) 340px; }
        }
      `}</style>
      <div className="trip-hub-grid max-w-[1440px] mx-auto px-4 sm:px-6 py-6 w-full min-w-0 box-border grid grid-cols-1 gap-6 items-start">
        <div className="min-w-0 w-full">
        {activeTab === 'overview' && (
          <>
            {nightsAdjustedNote && (
              <p className="wn-hotel-note mb-6 text-sm text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-3 py-2.5">
                {nightsAdjustedNote}
              </p>
            )}
            <TripWhatsNext
              tripId={trip.id}
              stops={displayStops}
              adults={adults}
              kids={kids}
              origin={trip.origin_city?.trim() || tripOverview.from}
              originLat={trip.origin_lat}
              originLng={trip.origin_lng}
              stayLocal={
                tripOverview.tripType === 'stay-local' ? tripOverview.localRange : null
              }
              storedLegs={trip.legs}
              returnFrom={returnFrom}
              startDate={trip.start_date}
              onOpenBookings={() => setActiveTab('bookings')}
              onOpenItinerary={() => setActiveTab('itinerary')}
            />

            {travelContext && (
              <TripGettingThere
                originLabel={travelContext.originLabel}
                scope={travelContext.scope}
                legs={travelContext.legs}
                saving={travelSaving}
                onOrigin={changeTravelOrigin}
                onMode={changeTravelMode}
                returnFrom={flyHomeAirportCity(returnFrom?.city || stops[stops.length - 1]?.city || '')}
                returnNote={flyHomeNote(
                  returnFrom
                    ? { ...returnFrom, city: flyHomeAirportCity(returnFrom.city) }
                    : stops[stops.length - 1]
                      ? {
                          city: flyHomeAirportCity(stops[stops.length - 1].city || stops[stops.length - 1].destination),
                          country: stops[stops.length - 1].country || '',
                          lat: null,
                          lng: null,
                        }
                      : null,
                  stops[stops.length - 1]?.city
                )}
                onReturnFrom={(place) => {
                  const prefs =
                    trip.preferences && typeof trip.preferences === 'object'
                      ? { ...(trip.preferences as Record<string, unknown>) }
                      : {};
                  const returnFrom = {
                    city: place.city.split(',')[0].trim(),
                    country: place.country ?? '',
                    lat: place.lat,
                    lng: place.lng,
                  };
                  void ensureLandCrossings([
                    { lat: trip.origin_lat, lng: trip.origin_lng },
                    ...stops.map((stop) => ({ lat: stop.lat, lng: stop.lng })),
                    { lat: place.lat, lng: place.lng },
                  ]).finally(() => {
                  const next = resolveTripContext({
                    originLabel: travelContext?.originLabel || trip.origin_city || '',
                    originCountry: trip.origin_country,
                    originLat: trip.origin_lat,
                    originLng: trip.origin_lng,
                    stops,
                    localRange: travelLocalRange,
                    storedLegs: [],
                    returnFrom,
                  });
                  void saveTravel(
                    {
                      preferences: { ...prefs, returnFrom },
                      legs: next.legs,
                      travel_scope: next.scope,
                    },
                    next
                  );
                  });
                }}
              />
            )}

            {displayStops.length > 0 && (
              <TripHubStopsSection
                stops={stops}
                isEditing={isEditing}
                draftStops={draftStops}
                draftTripStart={draftTripStart}
                onDraftTripStartChange={handleTripStartChange}
                onDraftStopsChange={handleDraftStopsChange}
                validationErrors={validationErrors}
                tripStartDate={trip.start_date}
                tripEndDate={trip.end_date}
                tripOverviewDescription={tripOverview.description}
                stopPreviews={stopPreviews}
                tripId={trip.id}
                confirmingStopId={confirmingStopId}
                onAdjustNights={(next) => saveStopsOnly(next, { recordUndo: true })}
                onSaveRoute={(next) => saveStopsOnly(next, { recordUndo: true, recalculateLegs: true })}
                undoVisible={canUndo}
                onUndo={() => {
                  void undoChange();
                }}
                onConfirmCity={async (nextStops) => {
                  const changed = nextStops.find((stop, i) => stop.city !== stops[i]?.city);
                  setConfirmingStopId(changed?.id ?? null);
                  try {
                    await saveStopsOnly(nextStops);
                  } catch (err) {
                    setSaveError(err instanceof Error ? err.message : 'Could not save this location.');
                  } finally {
                    setConfirmingStopId(null);
                  }
                }}
              />
            )}

            {fitState && (
              <BudgetFitBanner
                state={fitState}
                busy={fitBusy}
                onRaiseBudget={() => void applyBudgetFix('raise')}
                onShorten={() => void applyBudgetFix('shorten')}
                onBudgetStays={() => void applyBudgetFix('stays')}
              />
            )}

            {weatherPlaces.length > 0 && <TripMonthWeather places={weatherPlaces} />}

            {displayStops.length > 0 && (
              <div className="lg:hidden mb-6">
                <TripRouteMap tripId={trip.id} stops={displayStops} returnFrom={returnFrom} />
              </div>
            )}
          </>
        )}

        {activeTab === 'bookings' && (
          <BookingsTab
            tripId={trip.id}
            adults={trip.adults ?? 1}
            kids={trip.kids ?? 0}
            origin={trip.origin_city?.trim() || tripOverview.from}
            originLat={trip.origin_lat}
            originLng={trip.origin_lng}
            stops={displayStops}
            stayLocal={
              tripOverview.tripType === 'stay-local' ? tripOverview.localRange : null
            }
            storedLegs={trip.legs}
            returnFrom={returnFrom}
            originCountry={tripOverview.originCountry}
            destinationCountry={tripOverview.destinationCountry}
            tripType={
              tripOverview.tripType === 'stay-local'
                ? 'stay-local'
                : displayStops.length > 1
                  ? 'multi-city'
                  : 'single'
            }
          />
        )}

        {activeTab === 'itinerary' && (
          <TripItineraryTab
            tripId={trip.id}
            stops={stops}
            active={activeTab === 'itinerary'}
            stayLocal={
              tripOverview.tripType === 'stay-local' ? tripOverview.localRange : null
            }
          />
        )}

        {activeTab === 'budget' && (
          <TripBudgetTab
            tripId={trip.id}
            budgetAmount={trip.budget_amount}
            hotelEstimate={hotelEstimate}
            flightEstimate={flightEstimate}
            hotelNote={null}
            fitState={fitState}
            fitBusy={fitBusy}
            dailyEstimate={livePlan.breakdown.daily}
            onRaiseBudget={() => void applyBudgetFix('raise')}
            onShorten={() => void applyBudgetFix('shorten')}
            onBudgetStays={() => void applyBudgetFix('stays')}
            startDate={trip.start_date}
            stops={stops}
            adults={adults}
            kids={kids}
          />
        )}
        </div>

        <aside className="hidden lg:flex flex-col gap-4 sticky top-28 self-start w-full max-h-[calc(100vh-8rem)] overflow-y-auto">
          <div id="trip-hub-map-slot">
            {activeTab !== 'itinerary' && displayStops.length > 0 && (
              <TripRouteMap tripId={trip.id} stops={displayStops} embedded returnFrom={returnFrom} />
            )}
          </div>
          <div id="trip-hub-chat-slot" />
        </aside>
      </div>
      <TripChatPanel
        tripId={trip.id}
        initialMessages={chatMessages}
        initialUndoAvailable={undoAvailable}
        initialUndoExpiresAt={undoExpiresAt}
        example={tripAssistantExample(displayStops)}
      />
      <ToastContainer toasts={toasts} onDismiss={removeToast} />
    </div>
  );
}

function TripDetailsFields({
  start,
  end,
  nights,
  flexibleMonths,
  flexibleLength,
  adults,
  kids,
  budget,
  onDates,
  onNights,
  onAdults,
  onKids,
  onBudget,
}: {
  start: string;
  end: string;
  nights: string;
  flexibleMonths: string[];
  flexibleLength: FlexibleLength | null;
  adults: number;
  kids: number;
  budget: string;
  onDates: (next: AppliedDates) => void;
  onNights: (value: string) => void;
  onAdults: (value: number) => void;
  onKids: (value: number) => void;
  onBudget: (value: string) => void;
}) {
  const field: CSSProperties = {
    background: '#fff',
    border: '1px solid #EAE3D5',
    borderRadius: 8,
    color: '#1C1917',
    padding: '6px 8px',
    fontSize: 14,
    width: '100%',
  };
  const labelClass = 'wn-kicker mb-1';
  return (
    <>
      <label style={{ minWidth: 240, flex: 1 }}>
        <div className={labelClass}>Dates</div>
        <DateRangePicker
          tone="light"
          startDate={start}
          endDate={end}
          flexibleMonths={flexibleMonths}
          flexibleLength={flexibleLength}
          nights={
            start && end
              ? nightsBetween(start, end)
              : flexibleMonths.length
                ? parseInt(nights, 10) || null
                : null
          }
          onApply={onDates}
        />
      </label>
      <label style={{ width: 80 }}>
        <div className={labelClass}>Nights</div>
        <input
          type="number"
          min={1}
          max={60}
          value={nights}
          onChange={(e) => onNights(e.target.value)}
          style={field}
          aria-label="Nights"
        />
      </label>
      <label style={{ width: 80 }}>
        <div className={labelClass}>Adults</div>
        <input
          type="number"
          min={1}
          max={20}
          value={adults}
          onChange={(e) => onAdults(Number(e.target.value))}
          style={field}
          aria-label="Adults"
        />
      </label>
      <label style={{ width: 80 }}>
        <div className={labelClass}>Children</div>
        <input
          type="number"
          min={0}
          max={20}
          value={kids}
          onChange={(e) => onKids(Number(e.target.value))}
          style={field}
          aria-label="Children"
        />
      </label>
      <label style={{ width: 120 }}>
        <div className={labelClass}>Budget</div>
        <input
          type="number"
          min={0}
          value={budget}
          onChange={(e) => onBudget(e.target.value)}
          style={field}
          aria-label="Budget"
          placeholder="USD"
        />
      </label>
    </>
  );
}

export default function TripHub(props: TripHubProps) {
  return (
    <Suspense
      fallback={
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          Loading trip hub…
        </div>
      }
    >
      <TripHubContent {...props} />
    </Suspense>
  );
}
