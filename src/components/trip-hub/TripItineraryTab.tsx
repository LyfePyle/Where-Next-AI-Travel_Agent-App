'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { newBlankBlock } from '@/lib/generate-itinerary-days';
import { sortBlocksByTimeOfDay } from '@/lib/itinerary-blocks';
import { dayIdAfterScroll, dayIdNearestMap } from '@/lib/day-map-view';
import { mapPointIdForBlock } from '@/lib/itinerary-map-points';
import { travelNoteTitle } from '@/lib/itinerary-travel-note';
import { pickTourSuggestionDays } from '@/lib/itinerary-free-time';
import {
  TRIP_ITINERARY_CHANGED_EVENT,
  focusTripChat,
  itineraryDayChatDraft,
} from '@/lib/trip-chat-focus';
import { shortStopLabel } from '@/lib/place-names';
import TripItineraryMap from '@/components/trip-hub/TripItineraryMap';
import TourDaySuggestionCard, {
  type TourDaySuggestionPayload,
} from '@/components/trip-hub/TourDaySuggestionCard';
import type { ItineraryBlock, TripItineraryDay } from '@/types/itinerary';
import type { TripStop } from '@/types/trip';
import { lastStopNeedsDepartureDay, tripDayNumberById } from '@/lib/trip-day-count';
import { tripKnownNights } from '@/lib/trip-stops';
import type { LocalRange } from '@/lib/stay-local';
import Link from 'next/link';

interface TripItineraryTabProps {
  tripId: string;
  stops: TripStop[];
  active: boolean;
  stayLocal?: LocalRange | null;
  /** When set, Plan writes days for this stop only and never for the rest of the trip. */
  onlyStopId?: string;
}

const TIME_ICON: Record<string, string> = {
  morning: '🌅',
  afternoon: '☀️',
  evening: '🌆',
};

function fmtDate(d: string | null) {
  if (!d) return '';
  try {
    return new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  } catch {
    return d;
  }
}

function stopLabel(stop: TripStop): string {
  return shortStopLabel(stop);
}

export default function TripItineraryTab({ tripId, stops, active, stayLocal, onlyStopId }: TripItineraryTabProps) {
  const router = useRouter();
  const [days, setDays] = useState<TripItineraryDay[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dayCountInput, setDayCountInput] = useState('');
  const dayCountPrefill = useRef(false);
  const [savingDayId, setSavingDayId] = useState<string | null>(null);
  const [selectedDayId, setSelectedDayId] = useState<string | null>(null);
  const [planningLast, setPlanningLast] = useState(false);
  const ignoreScrollSync = useRef(false);
  const lockedDayId = useRef<string | null>(null);
  const [mapPlacement, setMapPlacement] = useState<'pending' | 'inline' | 'rail'>('pending');
  const [mapSlot, setMapSlot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const update = () => {
      const slot = document.getElementById('trip-hub-map-slot');
      if (media.matches && slot) {
        setMapSlot(slot);
        setMapPlacement('rail');
      } else {
        setMapSlot(null);
        setMapPlacement('inline');
      }
    };
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [dismissedStops, setDismissedStops] = useState<Set<string>>(new Set());
  const [tourSuggest, setTourSuggest] = useState<
    Record<
      string,
      {
        payload?: TourDaySuggestionPayload;
        loading: boolean;
        swapping: boolean;
        error: string | null;
        alternatives: TourDaySuggestionPayload[] | null;
        confirm: boolean;
        skipped?: boolean;
      }
    >
  >({});
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const dismissKey = `wn-tour-suggest-dismiss:${tripId}`;

  const orderedDays = useMemo(
    () =>
      stops.flatMap((stop) =>
        days.filter((d) => d.stop_id === stop.id).sort((a, b) => a.day_index - b.day_index)
      ),
    [stops, days]
  );
  const dayNumber = useMemo(() => tripDayNumberById(stops, days), [stops, days]);
  const needsLastDay = useMemo(
    () => lastStopNeedsDepartureDay(stops, days),
    [stops, days]
  );

  useEffect(() => {
    if (orderedDays.length === 0) {
      setSelectedDayId(null);
      return;
    }
    if (selectedDayId && orderedDays.some((d) => d.id === selectedDayId)) return;
    setSelectedDayId(orderedDays[0].id);
  }, [orderedDays, selectedDayId]);

  const fetchDays = useCallback(async () => {
    const res = await fetch(`/api/trips/${tripId}/itinerary`);
    const data = await res.json();
    if (!res.ok) {
      if (res.status === 503) {
        setError(data.error || 'Run add-itinerary-days.sql migration first.');
      } else {
        setError(data.error || 'Failed to load itinerary');
      }
      return null;
    }
    setDays(data.days ?? []);
    setComplete(!!data.complete);
    setError(null);
    return data as { days: TripItineraryDay[]; complete: boolean; needsDayCount?: boolean };
  }, [tripId]);

  const needsDayCount = tripKnownNights(stops) == null && days.length === 0;

  const triggerGenerate = useCallback(
    async (daysOverride?: number) => {
      setGenerating(true);
      setError(null);
      try {
        const res = await fetch(`/api/trips/${tripId}/itinerary`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            onlyStopId
              ? { stopId: onlyStopId }
              : daysOverride != null && Number.isFinite(daysOverride)
                ? { days: daysOverride }
                : {}
          ),
        });
        const data = await res.json();
        if (res.status === 409 && data.code === 'NEEDS_DAY_COUNT') {
          setError(null);
          return;
        }
        if (!res.ok) {
          setError(data.error || 'Generation failed');
          return;
        }
        setDays(data.days ?? []);
        setComplete(!!data.complete);
        if (daysOverride != null) {
          router.refresh();
        }
      } catch {
        setError('Network error during generation');
      } finally {
        setGenerating(false);
      }
    },
    [onlyStopId, tripId, router]
  );

  useEffect(() => {
    if (!active) return;

    let cancelled = false;
    (async () => {
      setLoading(true);
      await fetchDays();
      if (cancelled) return;
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [active, tripId, fetchDays]);

  useEffect(() => {
    if (dayCountPrefill.current) return;
    if (days.length > 0) {
      setDayCountInput(String(days.length));
      dayCountPrefill.current = true;
    }
  }, [days.length]);

  const submitDayCount = () => {
    const n = parseInt(dayCountInput, 10);
    if (!Number.isFinite(n) || n < 1) {
      setError('Enter how many days this trip is.');
      return;
    }
    void triggerGenerate(Math.min(30, n));
  };

  useEffect(() => {
    if (!active || complete || generating || needsDayCount || days.length === 0) {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
      return;
    }

    pollRef.current = setInterval(() => {
      void fetchDays();
    }, 4000);

    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [active, complete, generating, needsDayCount, days.length, fetchDays]);

  useEffect(() => {
    if (!active) return;
    void fetchDays();
  }, [active, stops, fetchDays]);

  useEffect(() => {
    const onItineraryChanged = () => {
      void fetchDays();
    };
    window.addEventListener(TRIP_ITINERARY_CHANGED_EVENT, onItineraryChanged);
    return () => window.removeEventListener(TRIP_ITINERARY_CHANGED_EVENT, onItineraryChanged);
  }, [fetchDays]);

  useEffect(() => {
    if (!active || orderedDays.length === 0) return;

    const syncFromScroll = () => {
      if (ignoreScrollSync.current) return;
      lockedDayId.current = null;
      const map = document.querySelector('.leaflet-container');
      const mapBottom = map?.getBoundingClientRect().bottom ?? 220;
      const measured = orderedDays.map((day) => {
        const node = document.querySelector(`[data-itinerary-day="${day.id}"]`);
        const box = node?.getBoundingClientRect();
        return {
          id: day.id,
          top: box?.top ?? Number.POSITIVE_INFINITY,
          bottom: box?.bottom ?? Number.NEGATIVE_INFINITY,
        };
      });
      const visibleDayId = dayIdNearestMap(measured, mapBottom);
      const next = dayIdAfterScroll({
        lockedDayId: lockedDayId.current,
        visibleDayId,
        currentDayId: selectedDayId,
      });
      if (next) setSelectedDayId(next);
    };

    window.addEventListener('scroll', syncFromScroll, { passive: true });
    return () => window.removeEventListener('scroll', syncFromScroll);
  }, [active, orderedDays, selectedDayId]);

  useEffect(() => {
    const ordered = stops.flatMap((stop) =>
      days
        .filter((d) => d.stop_id === stop.id)
        .sort((a, b) => a.day_index - b.day_index)
    );
    if (ordered.length === 0) {
      setSelectedDayId(null);
      setSelectedBlockId(null);
      return;
    }
    setSelectedDayId((prev) =>
      prev && ordered.some((d) => d.id === prev) ? prev : ordered[0].id
    );
    setSelectedBlockId((prev) =>
      prev && ordered.some((d) => d.blocks.some((b) => b.id === prev)) ? prev : null
    );
  }, [days, stops]);

  const saveDayBlocks = useCallback(
    async (dayId: string, blocks: ItineraryBlock[]) => {
      setSavingDayId(dayId);
      try {
        const res = await fetch(`/api/trips/${tripId}/itinerary`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dayId, blocks }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Failed to save');
          return;
        }
        if (data.day) {
          setDays((prev) =>
            prev.map((d) => (d.id === dayId ? { ...d, blocks: data.day.blocks } : d))
          );
        }
      } catch {
        setError('Failed to save changes');
      } finally {
        setSavingDayId(null);
      }
    },
    [tripId]
  );

  const selectDay = (dayId: string) => {
    lockedDayId.current = dayId;
    setSelectedDayId(dayId);
    setSelectedBlockId(null);
  };

  const selectDayFromMap = (dayId: string) => {
    selectDay(dayId);
    ignoreScrollSync.current = true;
    document
      .querySelector<HTMLElement>(`[data-itinerary-day="${dayId}"]`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      ignoreScrollSync.current = false;
    }, 900);
  };

  const planLastDay = useCallback(async () => {
    setPlanningLast(true);
    setError(null);
    try {
      const res = await fetch(`/api/trips/${tripId}/itinerary`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planLastDay: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not plan the last day');
        return;
      }
      setDays(data.days ?? []);
      setComplete(!!data.complete);
    } catch {
      setError('Network error while planning the last day');
    } finally {
      setPlanningLast(false);
    }
  }, [tripId]);

  const selectBlock = (day: TripItineraryDay, blockId: string) => {
    setSelectedDayId(day.id);
    setSelectedBlockId(blockId);
  };

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(dismissKey);
      if (!raw) {
        setDismissedStops(new Set());
        return;
      }
      const ids = JSON.parse(raw) as unknown;
      setDismissedStops(
        new Set(Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : [])
      );
    } catch {
      setDismissedStops(new Set());
    }
    setTourSuggest({});
  }, [dismissKey]);

  const eligibleTourDays = useMemo(() => {
    if (!complete) return [];
    return pickTourSuggestionDays(days).filter((d) => !dismissedStops.has(d.stop_id));
  }, [complete, days, dismissedStops]);

  const loadTourSuggestion = useCallback(async (dayId: string) => {
    setTourSuggest((prev) => ({
      ...prev,
      [dayId]: {
        loading: true,
        swapping: false,
        error: null,
        alternatives: prev[dayId]?.alternatives ?? null,
        confirm: false,
        payload: prev[dayId]?.payload,
      },
    }));
    try {
      const res = await fetch(`/api/trips/${tripId}/itinerary/tour-suggest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dayId }),
      });
      const data = await res.json();
      if (res.status === 409) {
        setTourSuggest((prev) => ({
          ...prev,
          [dayId]: {
            loading: false,
            swapping: false,
            error: null,
            alternatives: null,
            confirm: false,
            skipped: true,
          },
        }));
        return;
      }
      if (!res.ok) {
        setTourSuggest((prev) => ({
          ...prev,
          [dayId]: {
            loading: false,
            swapping: false,
            error: data.error || 'Could not suggest a walking tour',
            alternatives: null,
            confirm: false,
          },
        }));
        return;
      }
      setTourSuggest((prev) => ({
        ...prev,
        [dayId]: {
          payload: data.suggestion,
          loading: false,
          swapping: false,
          error: null,
          alternatives: null,
          confirm: false,
        },
      }));
    } catch {
      setTourSuggest((prev) => ({
        ...prev,
        [dayId]: {
          loading: false,
          swapping: false,
          error: 'Could not suggest a walking tour',
          alternatives: null,
          confirm: false,
        },
      }));
    }
  }, [tripId]);

  const dismissTourStop = (stopId: string, dayId: string) => {
    setDismissedStops((prev) => {
      const next = new Set(prev);
      next.add(stopId);
      try {
        sessionStorage.setItem(dismissKey, JSON.stringify([...next]));
      } catch {
        /* ignore */
      }
      return next;
    });
    setTourSuggest((prev) => {
      const next = { ...prev };
      delete next[dayId];
      return next;
    });
  };

  const loadTourAlternatives = async (dayId: string) => {
    setTourSuggest((prev) => ({
      ...prev,
      [dayId]: { ...prev[dayId], swapping: true, error: null, confirm: false, loading: false },
    }));
    try {
      const res = await fetch(`/api/trips/${tripId}/itinerary/tour-suggest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dayId, alternatives: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTourSuggest((prev) => ({
          ...prev,
          [dayId]: {
            ...prev[dayId],
            swapping: false,
            error: data.error || 'Could not load other tours',
          },
        }));
        return;
      }
      setTourSuggest((prev) => ({
        ...prev,
        [dayId]: {
          ...prev[dayId],
          swapping: false,
          alternatives: data.options ?? [],
        },
      }));
    } catch {
      setTourSuggest((prev) => ({
        ...prev,
        [dayId]: { ...prev[dayId], swapping: false, error: 'Could not load other tours' },
      }));
    }
  };

  const pickTourAlternative = async (dayId: string, option: TourDaySuggestionPayload) => {
    setTourSuggest((prev) => ({
      ...prev,
      [dayId]: {
        ...prev[dayId],
        payload: option,
        confirm: false,
        swapping: true,
        loading: false,
      },
    }));
    try {
      const res = await fetch(`/api/trips/${tripId}/itinerary/tour-suggest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dayId, blocks: option.blocks }),
      });
      const data = await res.json();
      if (res.ok && data.suggestion?.blocks) {
        setTourSuggest((prev) => ({
          ...prev,
          [dayId]: {
            ...prev[dayId],
            payload: { ...option, blocks: data.suggestion.blocks },
            swapping: false,
          },
        }));
        return;
      }
    } catch {
      /* keep un-geocoded option */
    }
    setTourSuggest((prev) => ({
      ...prev,
      [dayId]: { ...prev[dayId], swapping: false },
    }));
  };

  const acceptTourSuggestion = async (day: TripItineraryDay) => {
    const payload = tourSuggest[day.id]?.payload;
    if (!payload?.blocks?.length) return;
    await saveDayBlocks(day.id, payload.blocks);
    setTourSuggest((prev) => {
      const next = { ...prev };
      delete next[day.id];
      return next;
    });
  };

  const openDayInChat = (day: TripItineraryDay) => {
    const stop = stops.find((s) => s.id === day.stop_id);
    const city = stop ? stopLabel(stop) : 'this stop';
    setSelectedDayId(day.id);
    focusTripChat({
      draft: itineraryDayChatDraft(city, day.day_index),
      focusDayId: day.id,
    });
  };

  const highlightedPointId = (() => {
    if (!selectedBlockId || !selectedDayId) return null;
    const day = days.find((d) => d.id === selectedDayId);
    const block = day?.blocks.find((b) => b.id === selectedBlockId);
    if (!day || !block) return null;
    return mapPointIdForBlock(day, block);
  })();

  const addBlock = (day: TripItineraryDay) => {
    const block = newBlankBlock();
    void saveDayBlocks(day.id, [...day.blocks, block]);
  };

  const removeBlock = (day: TripItineraryDay, blockId: string) => {
    void saveDayBlocks(
      day.id,
      day.blocks.filter((b) => b.id !== blockId)
    );
  };

  if (loading && days.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '2rem 1rem' }}>
        <p style={{ fontSize: 14, color: '#78716C' }}>Loading itinerary…</p>
      </div>
    );
  }

  if (error && days.length === 0 && !needsDayCount) {
    return (
      <div style={{ textAlign: 'center', padding: '2rem 1rem' }}>
        <p style={{ fontSize: 14, color: '#B91C1C', marginBottom: 12 }}>{error}</p>
        <button type="button" onClick={() => void triggerGenerate()} className="wn-btn">
          Finish the plan
        </button>
      </div>
    );
  }

  const map = (
    <TripItineraryMap
      tripId={tripId}
      stops={stops}
      days={days}
      selectedDayId={selectedDayId}
      highlightedPointId={highlightedPointId}
      onSelectDay={selectDayFromMap}
    />
  );

  return (
    <div style={{ padding: '0 0 1.5rem' }}>
      {mapSlot
        ? createPortal(map, mapSlot)
        : mapPlacement === 'inline'
          ? (
            <div
              className="sticky z-20 -mx-4 mb-4 bg-[#F5F0E8] px-4 pt-1 lg:static lg:mx-0 lg:bg-transparent lg:px-0"
              style={{ top: '6.5rem' }}
            >
              {map}
            </div>
          )
          : null}

      {stayLocal === 'in-town' && stops[0] && (
        <Link
          href={`/tour?city=${encodeURIComponent(stops[0].city?.trim() || stops[0].destination.split(',')[0]?.trim() || stops[0].destination)}&country=${encodeURIComponent(stops[0].country?.trim() || '')}&trip_id=${encodeURIComponent(tripId)}`}
          className="wn-btn mb-4"
        >
          Walking tour in {stops[0].city?.trim() || stops[0].destination.split(',')[0]?.trim()}
        </Link>
      )}

      {needsLastDay && !onlyStopId && !planningLast && !generating && (
        <div
          style={{
            marginBottom: 16,
            padding: '12px 14px',
            background: '#FFFBEB',
            border: '1px solid #FDE68A',
            borderRadius: 8,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <p style={{ margin: 0, fontSize: 13, color: '#92400E', lineHeight: 1.45 }}>
            This plan stops the night before you leave. The last morning is still open.
          </p>
          <button
            type="button"
            onClick={() => void planLastDay()}
            style={{
              padding: '10px 16px',
              background: '#D97706',
              color: '#fff',
              border: 'none',
              borderRadius: 8,
              fontSize: 13,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            Plan your last day
          </button>
        </div>
      )}

      {planningLast && (
        <div
          style={{
            marginBottom: 16,
            padding: '10px 14px',
            background: '#FFFBEB',
            border: '1px solid #FDE68A',
            borderRadius: 8,
            fontSize: 13,
            color: '#92400E',
          }}
        >
          Planning the last morning…
        </div>
      )}

      {(generating || (!onlyStopId && !complete && !needsDayCount && days.length > 0)) && (
        <div
          style={{
            marginBottom: 16,
            padding: '10px 14px',
            background: '#FFFBEB',
            border: '1px solid #FDE68A',
            borderRadius: 8,
            fontSize: 13,
            color: '#92400E',
          }}
        >
          {generating ? 'Generating your day-by-day plan…' : 'Still building some days…'}
        </div>
      )}

      {needsDayCount && !generating && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitDayCount();
          }}
          style={{
            marginBottom: 16,
            padding: '16px 18px',
            background: '#FFFBEB',
            border: '1px solid #FDE68A',
            borderRadius: 10,
          }}
        >
          <p style={{ fontSize: 15, fontWeight: 600, color: '#1C1917', marginBottom: 6 }}>
            How many days is this trip?
          </p>
          <p style={{ fontSize: 13, color: '#78716C', marginBottom: 12, lineHeight: 1.5 }}>
            Dates can stay blank. The plan will have exactly this many days, including the morning you leave.
          </p>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              type="number"
              min={1}
              max={30}
              inputMode="numeric"
              value={dayCountInput}
              onChange={(e) => setDayCountInput(e.target.value)}
              placeholder="e.g. 5"
              aria-label="Number of days"
              style={{
                width: 96,
                padding: '10px 12px',
                border: '1px solid #D6CFC4',
                borderRadius: 8,
                fontSize: 16,
                fontFamily: 'inherit',
              }}
            />
            <button
              type="submit"
              disabled={generating}
              style={{
                padding: '10px 18px',
                background: '#D97706',
                color: '#fff',
                border: 'none',
                borderRadius: 8,
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              Generate itinerary
            </button>
          </div>
        </form>
      )}

      {error && (
        <div
          style={{
            marginBottom: 12,
            padding: '8px 12px',
            background: '#FEF2F2',
            border: '1px solid #FECACA',
            borderRadius: 8,
            fontSize: 12,
            color: '#B91C1C',
          }}
        >
          {error}
        </div>
      )}

      {onlyStopId &&
        !generating &&
        days.filter((day) => day.stop_id === onlyStopId).length === 0 &&
        (stops.find((stop) => stop.id === onlyStopId) ?? stops[0]) && (
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <button type="button" onClick={() => void triggerGenerate()} className="wn-btn">
            Plan your days in {stopLabel((stops.find((stop) => stop.id === onlyStopId) ?? stops[0])!)}
          </button>
        </div>
      )}

      {!onlyStopId && !complete && !needsDayCount && days.length === 0 && !generating && (
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <p style={{ fontSize: 14, color: '#57534E', marginBottom: 12 }}>
            Finish the plan writes a starting itinerary for each stop.
          </p>
          <button type="button" onClick={() => void triggerGenerate()} className="wn-btn">
            Finish the plan
          </button>
        </div>
      )}

      {stops.map((stop) => {
        const stopDays = days
          .filter((d) => d.stop_id === stop.id)
          .sort((a, b) => a.day_index - b.day_index);

        if (stopDays.length === 0 && (complete || !generating)) return null;

        return (
          <section
            key={stop.id}
            data-stop-id={stop.id}
            style={{ marginBottom: 28 }}
          >
            <div
              className="wn-kicker"
              style={{
                marginBottom: 10,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              {stopLabel(stop)}
              <span style={{ flex: 1, height: 1, background: '#EAE3D5' }} />
            </div>

            {stopDays.length === 0 && !complete && !needsDayCount && generating && (
              <p style={{ fontSize: 13, color: '#A8A29E', fontStyle: 'italic' }}>
                Waiting for {stopLabel(stop)}…
              </p>
            )}

            {stopDays.map((day) => {
              const selected = day.id === selectedDayId;
              return (
              <div
                key={day.id}
                data-itinerary-day={day.id}
                style={{ marginBottom: 20, scrollMarginTop: 96 }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    marginBottom: 10,
                  }}
                >
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => selectDayFromMap(day.id)}
                    className={selected ? 'wn-chip is-selected' : 'wn-chip'}
                  >
                    Day {dayNumber.get(day.id) ?? day.day_index}
                    {stops.length > 1 ? ` · ${stopLabel(stop)}` : ''}
                    {day.date ? ` · ${fmtDate(day.date)}` : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => addBlock(day)}
                    disabled={savingDayId === day.id || day.blocks.length >= 6}
                    title="Add block"
                    aria-label="Add block"
                    className="wn-btn-outline min-h-[44px] min-w-[44px] shrink-0 touch-manipulation disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    +
                  </button>
                </div>

                <div>
                  {day.blocks.length === 0 && (
                    <p style={{ fontSize: 13, color: '#A8A29E', margin: '4px 0 8px' }}>
                      No blocks yet — tap + to add one.
                    </p>
                  )}

                  {sortBlocksByTimeOfDay(day.blocks).map((block) => {
                    const isHighlighted = block.id === selectedBlockId;
                    return (
                    <div
                      key={block.id}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isHighlighted}
                      onClick={() => selectBlock(day, block.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          selectBlock(day, block.id);
                        }
                      }}
                      className="wn-card"
                      style={{
                        display: 'flex',
                        gap: 10,
                        marginBottom: 8,
                        padding: '12px 14px',
                        cursor: 'pointer',
                        borderColor: isHighlighted ? '#1C1917' : undefined,
                        boxShadow: isHighlighted ? '0 0 0 1px #1C1917' : undefined,
                      }}
                    >
                      <div style={{ fontSize: 18, lineHeight: 1.2, paddingTop: 2 }}>
                        {TIME_ICON[block.time_of_day] ?? '📍'}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="wn-kicker" style={{ marginBottom: 2 }}>
                          {block.time_of_day}
                        </div>
                        <div className="font-serif" style={{ fontWeight: 500, fontSize: 16, marginBottom: 4 }}>
                          {block.title || 'Untitled'}
                        </div>
                        {block.description && (
                          <div style={{ fontSize: 13, color: '#57534E', lineHeight: 1.45 }}>
                            {block.description}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeBlock(day, block.id);
                        }}
                        disabled={savingDayId === day.id}
                        title="Remove block"
                        aria-label="Remove block"
                        className="self-start min-w-[44px] min-h-[44px] flex items-center justify-center border-0 bg-transparent text-[#A8A29E] text-xl touch-manipulation disabled:opacity-50 disabled:cursor-not-allowed hover:text-[#78716C]"
                      >
                        ×
                      </button>
                    </div>
                    );
                  })}

                  {day.travel_note && (
                    <div className="mt-2 mb-1 rounded-lg border border-amber-100 bg-amber-50 p-3">
                      <p className="mb-1 text-xs font-medium text-amber-900">
                        {travelNoteTitle(day.travel_note_kind)}
                      </p>
                      <p className="text-sm text-amber-800">{day.travel_note}</p>
                    </div>
                  )}

                  {eligibleTourDays.some((d) => d.id === day.id) &&
                    !tourSuggest[day.id]?.skipped &&
                    !tourSuggest[day.id]?.payload &&
                    !tourSuggest[day.id]?.loading &&
                    !tourSuggest[day.id]?.error && (
                    <button
                      type="button"
                      className="wn-btn-outline mt-2 mb-1"
                      onClick={() => void loadTourSuggestion(day.id)}
                    >
                      Suggest a walking tour
                    </button>
                  )}

                  {eligibleTourDays.some((d) => d.id === day.id) &&
                    !tourSuggest[day.id]?.skipped &&
                    (tourSuggest[day.id]?.payload ||
                      tourSuggest[day.id]?.loading ||
                      tourSuggest[day.id]?.error) && (
                    <TourDaySuggestionCard
                      title={tourSuggest[day.id]?.payload?.title || 'Walking tour'}
                      summary={tourSuggest[day.id]?.payload?.summary}
                      theme={tourSuggest[day.id]?.payload?.theme}
                      stopCount={tourSuggest[day.id]?.payload?.stopCount ?? 0}
                      extraStopNames={tourSuggest[day.id]?.payload?.extraStopNames ?? []}
                      loading={!tourSuggest[day.id] || tourSuggest[day.id].loading}
                      swapping={!!tourSuggest[day.id]?.swapping}
                      error={tourSuggest[day.id]?.error ?? null}
                      confirmOpen={!!tourSuggest[day.id]?.confirm}
                      alternatives={tourSuggest[day.id]?.alternatives ?? null}
                      hasExistingBlocks={day.blocks.length > 0}
                      onUse={() =>
                        setTourSuggest((prev) => ({
                          ...prev,
                          [day.id]: { ...prev[day.id], confirm: true, loading: false },
                        }))
                      }
                      onConfirmUse={() => void acceptTourSuggestion(day)}
                      onCancelConfirm={() =>
                        setTourSuggest((prev) => ({
                          ...prev,
                          [day.id]: { ...prev[day.id], confirm: false },
                        }))
                      }
                      onDismiss={() => dismissTourStop(day.stop_id, day.id)}
                      onSeeOthers={() => void loadTourAlternatives(day.id)}
                      onPickAlternative={(opt) => void pickTourAlternative(day.id, opt)}
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => openDayInChat(day)}
                    className="wn-day-chat touch-manipulation"
                  >
                    Change this day in chat
                  </button>
                </div>
              </div>
            );
            })}
          </section>
        );
      })}

      {days.length > 0 && (
      <p style={{ fontSize: 12, color: '#A8A29E', textAlign: 'center', marginTop: 8 }}>
        Starting-point plans — edit with +/× or ask chat to regenerate a day.
      </p>
      )}
    </div>
  );
}
