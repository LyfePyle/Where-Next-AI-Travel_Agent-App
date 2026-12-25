'use client';

import { useCallback, useEffect, Suspense, useRef, useState, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useStreamingSuggestions, type TripSuggestion } from '@/hooks/useStreamingSuggestions';
import { useToast, ToastContainer } from '@/hooks/useToast';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { stopsFromSearchParams, tripDestinationSummary, type TripStop } from '@/types/trip';
import { distributeStops } from '@/lib/stop-parser';
import { serializeStopsForDb, attachSuggestionPlaceToStops, groupStopsByCountry } from '@/lib/trip-stops';
import CompareSummaryBlock from '@/components/suggestions/CompareSummaryBlock';
import SuggestionsDrillDown from '@/components/suggestions/SuggestionsDrillDown';
import {
  buildDrillDownView,
  buildStopsFromSelection,
  suggestionPayloadForSelection,
} from '@/lib/suggestion-drilldown';
import type { NearbyPlace } from '@/lib/nearby-places';
import type { PlaceSuggestion } from '@/lib/place-suggest';
import {
  ADD_MORE_COUNT,
  CITY_LIMIT_MESSAGE,
  MAX_CITY_REFRESHES,
  MAX_SELECTED_CITIES,
  applyPickedToBoard,
  cityLabel,
  parsePickedParam,
  pickedToken,
  replaceCardIds,
  stopFromNearby,
  stopFromOwnPlace,
} from '@/lib/city-board';
import { orderCitiesByRoute, orderWithLock, routePoint, suggestCityCoord } from '@/lib/city-route';
import { redirectToLoginForTripSave } from '@/lib/pending-trip-save';
import { tripTitleForSave } from '@/lib/trip-title';
import { hotelBandForPlace } from '@/lib/budget-fit';
import { planTripHrefFromSearchParams } from '@/lib/plan-trip-params';
import {
  flexibleSummary,
  formatRangeTrigger,
  inferFlexibleLength,
  parseFlexibleMonths,
} from '@/lib/date-range';
import { formatGroundTravel, parseLocalRange } from '@/lib/stay-local';
import { planCostBreakdown } from '@/lib/budget-fit';
import { cleanPlaceLabel } from '@/lib/place-display-name';
import { wantsMultiCountryTrip } from '@/lib/home-trip-hints';
function searchedTripTitle(
  destination: string,
  stops: Array<{ city?: string; country?: string; destination?: string }> = []
): string {
  return tripTitleForSave(destination, stops);
}

function suggestionPlanStops(
  suggestion: TripSuggestion,
  startDate: string,
  tripNights: number
): TripStop[] {
  const names = suggestion.stops?.length
    ? suggestion.stops
    : [suggestion.city || suggestion.destination.split(',')[0]?.trim() || suggestion.destination];
  const nightsList =
    suggestion.stopNights?.length === names.length
      ? suggestion.stopNights
      : names.map(() => Math.max(1, Math.round(tripNights / names.length)));
  let cursor = startDate;
  return names.map((name, index) => {
    const nights = Math.max(1, nightsList[index] || 1);
    const start = cursor;
    const endDate = start
      ? new Date(Date.parse(`${start}T12:00:00Z`) + nights * 86_400_000).toISOString().slice(0, 10)
      : '';
    cursor = endDate;
    return {
      id: `plan-${index}`,
      city: name,
      country: suggestion.country,
      destination: suggestion.country ? `${name}, ${suggestion.country}` : name,
      startDate: start,
      endDate,
      nights,
    };
  });
}

function suggestionPlanTotal(
  suggestion: TripSuggestion,
  travelers: number,
  origin: string,
  startDate: string,
  tripNights: number
): number {
  const stops = suggestionPlanStops(suggestion, startDate, tripNights);
  return planCostBreakdown({
    stops,
    travelers,
    origin,
  }).total;
}

function getItineraryTeaser(suggestion: TripSuggestion): string[] {
  if (Array.isArray(suggestion.itineraryTeaser) && suggestion.itineraryTeaser.length) {
    return suggestion.itineraryTeaser.filter(Boolean).slice(0, 3);
  }
  if (suggestion.stops?.length) {
    return suggestion.stops.slice(0, 3).map((stop, i) => `Stop ${i + 1}: ${stop}`);
  }
  return suggestion.highlights.slice(0, 2).map((h, i) => `Day ${i + 1}: ${h}`);
}

function resolveStopsForSave(
  suggestion: TripSuggestion,
  urlStops: TripStop[],
  startDate: string,
  endDate: string
): TripStop[] | undefined {
  if (suggestion.tripType === 'stay-local' || suggestion.localRange) {
    const placeName = suggestion.city?.trim() || suggestion.destination;
    return [
      {
        id: 'stop-local',
        destination: placeName,
        city: suggestion.city,
        country: suggestion.country,
        startDate: startDate || '',
        endDate: endDate || '',
      },
    ];
  }
  const filledUrlStops = urlStops.filter((s) => s.destination.trim());
  const place = { city: suggestion.city, country: suggestion.country };
  if (filledUrlStops.length > 1) {
    return attachSuggestionPlaceToStops(filledUrlStops, place);
  }
  if (suggestion.stops && suggestion.stops.length > 1) {
    return attachSuggestionPlaceToStops(
      distributeStops(suggestion.stops, startDate || '', endDate || ''),
      place
    );
  }
  if (filledUrlStops.length === 1) {
    return attachSuggestionPlaceToStops(filledUrlStops, place);
  }
  if (!suggestion.destination.trim()) return undefined;
  return attachSuggestionPlaceToStops(
    [
      {
        id: 'stop-0',
        destination: suggestion.destination,
        startDate: startDate || '',
        endDate: endDate || '',
      },
    ],
    place
  );
}

function SuggestionsContent({
  initialPlanTripBackHref,
}: {
  initialPlanTripBackHref: string;
}) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { suggestions, compareSummary, refineMessage, isLoading, isStreaming, dataSource, fetchSuggestions, error } =
    useStreamingSuggestions();
  const { toasts, addToast, removeToast } = useToast();

  const stops = stopsFromSearchParams(searchParams);

  // Track which prefs came from the URL vs silent defaults used only for the AI API call.
  const hasFrom = searchParams.has('from');
  const hasStartDate = searchParams.has('startDate') && !!searchParams.get('startDate');
  const hasEndDate = searchParams.has('endDate') && !!searchParams.get('endDate');
  const hasTripDuration = searchParams.has('tripDuration');
  const hasBudgetAmount = searchParams.has('budgetAmount');
  const hasAdults = searchParams.has('adults');
  const hasKids = searchParams.has('kids');

  const rawDestination =
    stops.length > 0
      ? stops.map((s) => s.destination.trim()).filter(Boolean).join(' → ')
      : searchParams.get('destination') || '';
  const destination = rawDestination ? cleanPlaceLabel(rawDestination) : '';

  const from = searchParams.get('from') || 'Vancouver';
  const startDate = searchParams.get('startDate') || '';
  const endDate = searchParams.get('endDate') || '';
  const tripDurationFromParams = parseInt(searchParams.get('tripDuration') || '0', 10);
  const tripDuration =
    tripDurationFromParams > 0
      ? tripDurationFromParams
      : startDate && endDate
        ? Math.max(
            1,
            Math.round(
              (new Date(endDate).getTime() - new Date(startDate).getTime()) / (1000 * 60 * 60 * 24)
            )
          )
        : 7;
  const budgetStyle = searchParams.get('budgetStyle') || 'comfortable';
  const budgetAmount = hasBudgetAmount
    ? parseInt(searchParams.get('budgetAmount') || '', 10)
    : NaN;
  const tripBudget = Number.isFinite(budgetAmount) && budgetAmount > 0 ? budgetAmount : undefined;
  const vibe = searchParams.get('vibe') || '';
  const vibesParam = searchParams.get('vibes');
  const vibesFromUrl = Array.isArray(vibesParam)
    ? vibesParam
    : vibesParam
      ? vibesParam.split(',').filter(Boolean)
      : [];
  const vibes = vibe && !vibesFromUrl.includes(vibe) ? [...vibesFromUrl, vibe] : vibesFromUrl;
  const additionalDetails = searchParams.get('additionalDetails') || '';
  const adults = parseInt(searchParams.get('adults') || '2', 10);
  const kids = parseInt(searchParams.get('kids') || '0', 10);
  const travelerCount = Math.max(adults + kids, 1);
  const effectiveEndDate = useMemo(
    () =>
      endDate ||
      (startDate && tripDuration
        ? (() => {
            const d = new Date(`${startDate}T12:00:00`);
            d.setDate(d.getDate() + tripDuration);
            return d.toISOString().split('T')[0];
          })()
        : ''),
    [endDate, startDate, tripDuration]
  );
  const flexibleMonths = parseFlexibleMonths(searchParams.get('flexibleMonths'));
  const isFlexible = searchParams.get('dateMode') === 'flexible' && flexibleMonths.length > 0;
  const flexibleLength = isFlexible
    ? inferFlexibleLength(tripDuration, searchParams.get('flexibleLength'))
    : null;
  const whenLabel = isFlexible
    ? flexibleSummary(flexibleMonths, tripDuration, flexibleLength)
    : hasStartDate && hasEndDate
      ? formatRangeTrigger(startDate, endDate)
      : '';
  const tripTypeParam = searchParams.get('tripType');
  const tripType =
    tripTypeParam === 'stay-local'
      ? 'stay-local'
      : tripTypeParam === 'multi-country' ||
          wantsMultiCountryTrip(destination, additionalDetails)
        ? 'multi-country'
        : tripTypeParam === 'multi-city'
          ? 'multi-city'
          : stops.length > 1
            ? 'multi-city'
            : 'single';
  const localRange =
    tripType === 'stay-local'
      ? parseLocalRange(searchParams.get('localRange')) ??
        (destination && destination.toLowerCase() === from.toLowerCase() ? 'in-town' : 'day')
      : undefined;
  const numberOfStops = searchParams.get('numberOfStops')
    ? parseInt(searchParams.get('numberOfStops')!, 10)
    : stops.length > 1
      ? stops.length
      : undefined;
  const livePlanTripBackHref = planTripHrefFromSearchParams(searchParams);
  // Keep the first paint on the server-provided href so hydration stays stable.
  const [planTripBackHref, setPlanTripBackHref] = useState(initialPlanTripBackHref);
  useEffect(() => {
    setPlanTripBackHref(livePlanTripBackHref);
  }, [livePlanTripBackHref]);

  const buildFetchParams = useCallback(
    (options?: { skipCache?: boolean }) => ({
      from,
      destination: destination || null,
      stops: stops.length > 0 ? stops : undefined,
      startDate: isFlexible ? null : startDate || null,
      endDate: isFlexible ? null : endDate || null,
      tripDuration,
      dateMode: isFlexible ? 'flexible' : undefined,
      flexibleMonths: isFlexible ? flexibleMonths : undefined,
      flexibleLength: isFlexible && flexibleLength ? flexibleLength : undefined,
      budgetAmount: tripBudget,
      budgetDaily: searchParams.get('budgetDaily')
        ? parseInt(searchParams.get('budgetDaily')!, 10)
        : undefined,
      budgetFlights: searchParams.get('budgetFlights')
        ? parseInt(searchParams.get('budgetFlights')!, 10)
        : undefined,
      budgetHotels: searchParams.get('budgetHotels')
        ? parseInt(searchParams.get('budgetHotels')!, 10)
        : undefined,
      budgetStyle,
      vibes,
      additionalDetails: additionalDetails || null,
      adults,
      kids,
      tripType,
      localRange,
      numberOfStops:
        numberOfStops && numberOfStops >= 2 && numberOfStops <= 15 ? numberOfStops : undefined,
      maxFlightTime: searchParams.get('maxFlightTime')
        ? parseInt(searchParams.get('maxFlightTime')!, 10)
        : undefined,
      skipCache: options?.skipCache ?? false,
    }),
    [
      from,
      destination,
      stops,
      startDate,
      endDate,
      tripDuration,
      isFlexible,
      flexibleMonths,
      flexibleLength,
      tripBudget,
      budgetStyle,
      vibes,
      additionalDetails,
      adults,
      kids,
      tripType,
      localRange,
      numberOfStops,
      searchParams,
    ]
  );

  const searchKey = useMemo(() => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete('picked');
    return params.toString();
  }, [searchParams]);
  const [refreshKey, setRefreshKey] = useState(0);
  const skipCacheOnFetch = useRef(false);
  const [activeLane, setActiveLane] = useState<string | null>(null);
  const [selectedCityIds, setSelectedCityIds] = useState<Set<string>>(() => new Set());
  const [selectedOrder, setSelectedOrder] = useState<string[]>([]);
  const [orderLocked, setOrderLocked] = useState(false);
  const coordCache = useRef(new Map<string, { lat: number; lng: number }>());
  const [board, setBoard] = useState<TripStop[] | null>(null);
  const [cityReasons, setCityReasons] = useState<Record<string, string>>({});
  const [cityCalls, setCityCalls] = useState(0);
  const [citiesBusy, setCitiesBusy] = useState(false);
  const [cityNote, setCityNote] = useState('');
  const [isSavingSelection, setIsSavingSelection] = useState(false);
  const [saveConflict, setSaveConflict] = useState<{
    tripId: string;
    body: object;
  } | null>(null);
  const seededFor = useRef<string | null>(null);
  const seenRef = useRef<Set<string>>(new Set());
  const readyAtFetch = useRef(0);
  const [resultsReady, setResultsReady] = useState(0);

  const drillDownView = useMemo(
    () =>
      tripType === 'stay-local'
        ? null
        : buildDrillDownView(stops, suggestions, compareSummary, destination),
    [tripType, stops, suggestions, compareSummary, destination]
  );

  const countryGroups = useMemo(() => {
    if (!drillDownView) return [];
    if (board && board.length > 0) return groupStopsByCountry(board);
    return drillDownView.countryGroups;
  }, [drillDownView, board]);

  const primarySuggestion = useMemo(() => {
    if (!suggestions.length) return null;
    const withStops = suggestions.filter((s) => s.stops && s.stops.length >= 2);
    if (withStops.length === 0) return suggestions[0];
    return withStops.reduce((best, s) =>
      (s.stops?.length ?? 0) > (best.stops?.length ?? 0) ? s : best
    );
  }, [suggestions]);

  const toggleCitySelection = useCallback((cityId: string) => {
    setCityNote('');
    setSelectedCityIds((prev) => {
      const next = new Set(prev);
      if (next.has(cityId)) {
        next.delete(cityId);
        return next;
      }
      if (next.size >= MAX_SELECTED_CITIES) {
        setCityNote('A trip can include up to 8 cities.');
        return prev;
      }
      next.add(cityId);
      return next;
    });
  }, []);

  const handleSaveSelected = useCallback(async () => {
    if (!drillDownView || selectedCityIds.size === 0) {
      alert('Select at least one city to save as a trip.');
      return;
    }

    const effectiveEndDate =
      endDate ||
      (startDate && tripDuration
        ? (() => {
            const d = new Date(`${startDate}T12:00:00`);
            d.setDate(d.getDate() + tripDuration);
            return d.toISOString().split('T')[0];
          })()
        : '');

    if (!startDate || !effectiveEndDate) {
      alert(
        'Add trip start and end dates on Plan Trip before saving a multi-stop trip.'
      );
      return;
    }

    const builtStops = buildStopsFromSelection(
      countryGroups,
      selectedCityIds,
      primarySuggestion,
      startDate,
      effectiveEndDate,
      selectedOrder
    );

    if (!builtStops || builtStops.length === 0) {
      alert('Could not build a valid trip from your selection. Try selecting different cities.');
      return;
    }

    const serialized = serializeStopsForDb(builtStops);
    if (!serialized || serialized.length === 0) {
      alert('Could not build a valid trip from your selection. Try selecting different cities.');
      return;
    }

    const destination = tripDestinationSummary(serialized);
    const title = searchedTripTitle(searchParams.get('destination') || destination, serialized);
    const pickedCost = planCostBreakdown({
      stops: serialized,
      travelers: adults + kids,
      origin: from,
    });
    const suggestionPayload = suggestionPayloadForSelection(
      primarySuggestion,
      serialized,
      pickedCost.total
    );

    const saveBody = {
      destination,
      title,
      budgetAmount: tripBudget,
      estimatedCost: pickedCost.total,
      reason: primarySuggestion?.whyItFits,
      fitScore: primarySuggestion?.fitScore,
      bestTime: primarySuggestion?.seasonality,
      source: 'suggestions',
      tripDuration,
      travelers: adults + kids,
      adults,
      kids,
      startDate,
      endDate: effectiveEndDate,
      vibe: vibe || vibes[0] || undefined,
      additionalDetails: additionalDetails || undefined,
      suggestion: { ...suggestionPayload, from },
      from,
      orderLocked,
      originLat: (() => {
        const raw = searchParams.get('originLat');
        const value = raw == null || raw === '' ? NaN : Number(raw);
        return Number.isFinite(value) ? value : undefined;
      })(),
      originLng: (() => {
        const raw = searchParams.get('originLng');
        const value = raw == null || raw === '' ? NaN : Number(raw);
        return Number.isFinite(value) ? value : undefined;
      })(),
      originCountry: searchParams.get('originCountry') || undefined,
      stops: serialized,
    };

    setIsSavingSelection(true);
    try {
      const response = await fetch('/api/trips/saved', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(saveBody),
      });

      if (response.ok) {
                            window.location.href = '/dashboard';
        return;
      }

      if (response.status === 401) {
        redirectToLoginForTripSave(
          window.location.pathname + window.location.search,
          saveBody
        );
        return;
      }

      const errorData = await response.json().catch(() => ({}));
      if (response.status === 409) {
        setSaveConflict({
          tripId: typeof errorData.tripId === 'string' ? errorData.tripId : '',
          body: saveBody,
        });
      } else if (response.status === 429) {
        alert(`🚫 ${errorData.error || 'Save limit reached. Please try again later.'}`);
      } else {
        alert(
          `❌ ${errorData.error || errorData.message || 'Failed to save trip. Please try again.'}`
        );
      }
    } catch (err: unknown) {
      console.error('Error saving selected trip:', err);
      alert('❌ Network error. Please check your connection and try again.');
    } finally {
      setIsSavingSelection(false);
    }
  }, [
    drillDownView,
    countryGroups,
    selectedCityIds,
    selectedOrder,
    startDate,
    endDate,
    tripDuration,
    primarySuggestion,
    tripBudget,
    adults,
    kids,
    vibe,
    vibes,
    additionalDetails,
    from,
    orderLocked,
    searchParams,
  ]);

  useEffect(() => {
    if (resultsReady === readyAtFetch.current) return;
    if (isLoading || isStreaming || !drillDownView) return;
    if (seededFor.current === searchKey) return;
    seededFor.current = searchKey;
    const base = drillDownView.countryGroups.flatMap((group) => group.stops);
    const applied = applyPickedToBoard(base, parsePickedParam(searchParams.get('picked')));
    setBoard(applied.board);
    setSelectedCityIds(new Set(applied.selectedIds));
    setSelectedOrder(applied.selectedIds);
    setOrderLocked(false);
    seenRef.current = new Set(
      applied.board.map((stop) => cityLabel(stop).toLowerCase()).filter(Boolean)
    );
  }, [resultsReady, drillDownView, isLoading, isStreaming, searchKey, searchParams]);

  useEffect(() => {
    if (!board) return;
    if (selectedCityIds.size > 0 && selectedOrder.length === 0) return;
    const byId = new Map(board.map((stop) => [stop.id, stop]));
    const next = selectedOrder
      .map((id) => byId.get(id))
      .filter((stop): stop is TripStop => Boolean(stop && selectedCityIds.has(stop.id)))
      .map((stop) => pickedToken(stop))
      .join('|');
    const current = searchParams.get('picked') || '';
    if (next === current) return;
    const params = new URLSearchParams(searchParams.toString());
    if (next) params.set('picked', next);
    else params.delete('picked');
    router.replace(`/suggestions?${params.toString()}`, { scroll: false });
  }, [board, selectedCityIds, selectedOrder, searchParams, router]);

  const selectionKey = useMemo(() => [...selectedCityIds].sort().join('|'), [selectedCityIds]);

  useEffect(() => {
    if (!board || selectedCityIds.size === 0) {
      if (selectedCityIds.size === 0) {
        setSelectedOrder((prev) => (prev.length === 0 ? prev : []));
        setOrderLocked(false);
      }
      return;
    }
    let cancelled = false;
    const selected = board.filter((stop) => selectedCityIds.has(stop.id));
    const withKnown = selected.map((stop) => {
      const known = routePoint(stop) ?? coordCache.current.get(`${cityLabel(stop)}|${stop.country || ''}`);
      if (!known || (Number.isFinite(stop.lat) && Number.isFinite(stop.lng))) return stop;
      return { ...stop, lat: known.lat, lng: known.lng };
    });

    setSelectedOrder((prev) => {
      const repeatsCity = withKnown.some((stop, index) =>
        withKnown.some(
          (other, otherIndex) =>
            otherIndex !== index && cityLabel(stop).toLowerCase() === cityLabel(other).toLowerCase()
        )
      );
      const next = orderLocked || repeatsCity
        ? orderWithLock(prev, withKnown)
        : orderCitiesByRoute(withKnown).map((stop) => stop.id);
      if (next.length === prev.length && next.every((id, index) => id === prev[index])) return prev;
      return next;
    });

    const missing = withKnown.filter((stop) => !routePoint(stop));
    if (missing.length === 0) return;

    void (async () => {
      const found: Array<{ id: string; lat: number; lng: number; key: string }> = [];
      for (const stop of missing) {
        const coord = await suggestCityCoord(cityLabel(stop), stop.country || '');
        if (cancelled || !coord) continue;
        const key = `${cityLabel(stop)}|${stop.country || ''}`;
        coordCache.current.set(key, coord);
        found.push({ id: stop.id, ...coord, key });
      }
      if (cancelled || found.length === 0) return;
      setBoard((prev) => {
        if (!prev) return prev;
        const byId = new Map(found.map((row) => [row.id, row]));
        let changed = false;
        const next = prev.map((stop) => {
          const hit = byId.get(stop.id);
          if (!hit || (Number.isFinite(stop.lat) && Number.isFinite(stop.lng))) return stop;
          changed = true;
          return { ...stop, lat: hit.lat, lng: hit.lng };
        });
        return changed ? next : prev;
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [selectionKey, board, orderLocked, selectedCityIds]);

  const handleReorder = useCallback((ids: string[]) => {
    setOrderLocked(true);
    setSelectedOrder(ids);
  }, []);

  useEffect(() => {
    let cancelled = false;
    readyAtFetch.current = resultsReady;
    setActiveLane(null);
    setSelectedCityIds(new Set());
    setSelectedOrder([]);
    setOrderLocked(false);
    setBoard(null);
    setCityReasons({});
    setCityNote('');
    seededFor.current = null;
    seenRef.current = new Set();
    try {
      const stored = sessionStorage.getItem('wn-city-calls');
      const parsed = stored ? (JSON.parse(stored) as { key?: string; n?: number }) : null;
      setCityCalls(parsed?.key === searchKey.slice(0, 200) ? Number(parsed.n) || 0 : 0);
    } catch {
      setCityCalls(0);
    }
    const skipCache = skipCacheOnFetch.current;
    skipCacheOnFetch.current = false;
    void fetchSuggestions(buildFetchParams({ skipCache })).then(() => {
      if (!cancelled) setResultsReady((n) => n + 1);
    });
    return () => {
      cancelled = true;
    };
    // resultsReady is read once per search. Including it would refetch in a loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchKey, refreshKey]);

  useEffect(() => {
    if (!error) return;
    const retryAfter = error.retryAfter ?? 5;
    const message = error.status === 429
      ? `Too many requests. Try again in ${retryAfter}s.`
      : error.message;
    addToast(message, {
      variant: error.status === 429 ? 'warning' : 'error',
      durationMs: Math.min(retryAfter * 1000, 10000),
    });
  }, [error, addToast]);
  const getCrowdLevelColor = (level: string) => {
    switch (level) {
      case 'Low': return 'text-green-600 bg-green-100';
      case 'Medium': return 'text-yellow-600 bg-yellow-100';
      case 'High': return 'text-red-600 bg-red-100';
      default: return 'text-ink bg-cream';
    }
  };

  const handleRefresh = () => {
    skipCacheOnFetch.current = true;
    setRefreshKey((k) => k + 1);
  };

  const rememberCalls = useCallback(
    (used: number) => {
      setCityCalls(used);
      try {
        sessionStorage.setItem(
          'wn-city-calls',
          JSON.stringify({ key: searchKey.slice(0, 200), n: used })
        );
      } catch {
        /* private mode */
      }
    },
    [searchKey]
  );

  const fetchMoreCities = useCallback(
    async (country: string, count: number): Promise<NearbyPlace[] | null> => {
      if (cityCalls >= MAX_CITY_REFRESHES) {
        setCityNote(CITY_LIMIT_MESSAGE);
        return null;
      }
      const anchor =
        board?.find((stop) => (stop.country || '').toLowerCase() === country.toLowerCase()) ??
        board?.[0];
      setCitiesBusy(true);
      setCityNote('');
      try {
        const res = await fetch('/api/suggestions/nearby', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            region: country,
            country,
            anchor: anchor ? cityLabel(anchor) : country,
            existingPlaces: [...seenRef.current],
            additionalDetails: additionalDetails || null,
            searchKey: searchKey.slice(0, 200),
            count,
            adults,
            kids,
            vibes,
            budgetAmount: tripBudget,
            tripDuration,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          places?: NearbyPlace[];
          error?: string;
          callsUsed?: number;
        };
        if (!res.ok) {
          if (typeof data.callsUsed === 'number') rememberCalls(data.callsUsed);
          setCityNote(data.error || 'Could not load more places.');
          return null;
        }
        const places = Array.isArray(data.places) ? data.places : [];
        rememberCalls(typeof data.callsUsed === 'number' ? data.callsUsed : cityCalls + 1);
        for (const place of places) seenRef.current.add(place.name.toLowerCase());
        if (places.length === 0) {
          setCityNote('No new places that fit. Try adding your own.');
        }
        return places;
      } catch {
        setCityNote('Could not load more places.');
        return null;
      } finally {
        setCitiesBusy(false);
      }
    },
    [
      additionalDetails,
      adults,
      board,
      tripBudget,
      cityCalls,
      kids,
      rememberCalls,
      searchKey,
      tripDuration,
      vibes,
    ]
  );

  const handleShowDifferent = useCallback(
    async (country: string) => {
      if (!board || citiesBusy) return;
      const inCountry = board.filter((stop) => {
        const same = (stop.country || '').toLowerCase() === country.toLowerCase();
        return same && !selectedCityIds.has(stop.id);
      });
      if (inCountry.length === 0) {
        setCityNote('Every place on screen is already in your trip. Add more places to see new ones.');
        return;
      }
      const places = await fetchMoreCities(country, inCountry.length);
      if (!places || places.length === 0) return;
      const replacements = places.map((place, index) =>
        stopFromNearby(place, inCountry[index]?.order ?? board.length + index)
      );
      const replacedIds = inCountry.slice(0, replacements.length).map((stop) => stop.id);
      setBoard((prev) => (prev ? replaceCardIds(prev, replacedIds, replacements) : prev));
      setCityReasons((prev) => {
        const next = { ...prev };
        for (const id of replacedIds) delete next[id];
        replacements.forEach((stop, index) => {
          next[stop.id] = places[index]?.reason || 'Another place that fits this trip';
        });
        return next;
      });
    },
    [board, citiesBusy, fetchMoreCities, selectedCityIds]
  );

  const handleAddMore = useCallback(
    async (country: string) => {
      if (!board || citiesBusy) return;
      const places = await fetchMoreCities(country, ADD_MORE_COUNT);
      if (!places || places.length === 0) return;
      const start = board.reduce((max, stop) => Math.max(max, stop.order ?? 0), 0) + 1;
      const cards = places.map((place, index) => stopFromNearby(place, start + index));
      setBoard((prev) => (prev ? [...prev, ...cards] : cards));
      setCityReasons((prev) => {
        const next = { ...prev };
        cards.forEach((stop, index) => {
          next[stop.id] = places[index]?.reason || 'Another place that fits this trip';
        });
        return next;
      });
    },
    [board, citiesBusy, fetchMoreCities]
  );

  const handleAddOwn = useCallback(
    (place: PlaceSuggestion) => {
      if (!board) return;
      const ownCity = place.city?.trim();
    if (!ownCity) {
      setCityNote('Pick a city or town.');
      return;
    }
    const lastId = selectedOrder[selectedOrder.length - 1];
    const last = board.find((stop) => stop.id === lastId);
    if (last && cityLabel(last).toLowerCase() === ownCity.toLowerCase()) {
      setCityNote(`${ownCity} is already the last stop.`);
      return;
    }
    const existing = board.find(
      (stop) => cityLabel(stop).toLowerCase() === ownCity.toLowerCase()
    );
      if (existing && !selectedCityIds.has(existing.id)) {
        setSelectedCityIds((prev) => {
          if (prev.has(existing.id)) return prev;
          if (prev.size >= MAX_SELECTED_CITIES) {
            setCityNote('A trip can include up to 8 cities.');
            return prev;
          }
          const next = new Set(prev);
          next.add(existing.id);
          return next;
        });
        return;
      }
      if (selectedCityIds.size >= MAX_SELECTED_CITIES) {
        setCityNote('A trip can include up to 8 cities.');
        return;
      }
      const card = stopFromOwnPlace(
        place,
        board.reduce((max, stop) => Math.max(max, stop.order ?? 0), 0) + 1
      );
      if (!card) {
        setCityNote('Pick a city or town.');
        return;
      }
      seenRef.current.add(card.city!.toLowerCase());
      setBoard((prev) => (prev ? [...prev, card] : [card]));
      setSelectedCityIds((prev) => {
        const next = new Set(prev);
        next.add(card.id);
        return next;
      });
      setSelectedOrder((prev) => [...prev.filter((id) => id !== card.id), card.id]);
      setOrderLocked(true);
      setCityReasons((prev) => ({ ...prev, [card.id]: 'You added this' }));
      setCityNote('');
    },
    [board, selectedCityIds, selectedOrder]
  );

  const buildTripDetailsParams = useCallback(
    (suggestion: TripSuggestion) => {
      const params = new URLSearchParams({
        destination: suggestion.destination,
        startDate: startDate || '',
        endDate: endDate || '',
        adults: adults.toString(),
        kids: kids.toString(),
        budgetAmount: String(tripBudget ?? ''),
      });
      if (from) params.set('from', from);
      if (vibe) params.set('vibe', vibe);
      if (suggestion.description) params.set('description', suggestion.description);
      if (suggestion.whyItFits) params.set('whyItFits', suggestion.whyItFits);
      if (suggestion.fitScore) params.set('fitScore', String(suggestion.fitScore));
      if (suggestion.crowdLevel) params.set('crowdLevel', suggestion.crowdLevel);
      if (suggestion.seasonality) params.set('seasonality', suggestion.seasonality);
      if (suggestion.weather?.temp != null) {
        params.set('weatherTemp', String(suggestion.weather.temp));
      }
      if (suggestion.weather?.icon) params.set('weatherIcon', suggestion.weather.icon);
      if (suggestion.highlights?.length) {
        params.set('highlights', suggestion.highlights.join(','));
      }
      if (suggestion.flightBand) {
        params.set('flightMin', String(suggestion.flightBand.min));
        params.set('flightMax', String(suggestion.flightBand.max));
      }
      if (suggestion.hotelBand) {
        params.set('hotelMin', String(suggestion.hotelBand.min));
        params.set('hotelMax', String(suggestion.hotelBand.max));
        if (suggestion.hotelBand.style) params.set('hotelStyle', suggestion.hotelBand.style);
        if (suggestion.hotelBand.area) params.set('hotelArea', suggestion.hotelBand.area);
      }
      const stopsRaw = searchParams.get('stops');
      if (stopsRaw) params.set('stops', stopsRaw);
      return params;
    },
    [from, startDate, endDate, adults, kids, tripBudget, vibe, searchParams]
  );

  const formatMoney = (amount: number, currency: string) => {
    try {
      return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency,
        maximumFractionDigits: 0,
      }).format(amount);
    } catch {
      return `${currency} ${amount.toLocaleString()}`;
    }
  };

  if (isLoading && suggestions.length === 0) {
    return (
      <div className="min-h-screen bg-cream flex items-center justify-center">
        <div className="text-center max-w-sm">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-ink mb-4"></div>
          <h2 className="text-xl font-semibold mb-2">
            {localRange === 'in-town'
              ? `Planning your days in ${from}…`
              : localRange === 'day'
                ? `Finding day trips from ${from}…`
                : localRange === 'weekend'
                  ? `Finding weekends away from ${from}…`
                  : destination
                    ? `Finding trips to ${destination}…`
                    : 'Finding perfect destinations'}
          </h2>
          <p className="text-muted text-sm">
            {whenLabel ? whenLabel : 'Our AI is analysing your preferences...'}
          </p>
          <div className="mt-6 space-y-2">
            {(localRange
              ? ['Checking drive, ferry, and transit times...', 'Matching places to your vibes...', 'Keeping each idea to one stop...']
              : ['Checking flight routes...', 'Comparing hotel options...', 'Calculating your budget fit...']
            ).map((msg, i) => (
              <div
                key={msg}
                className="flex items-center gap-2 text-sm text-muted justify-center"
                style={{ animationDelay: `${i * 0.4}s`, animation: 'fadeIn 0.5s ease-in forwards', opacity: 0 }}
              >
                <div className="w-1.5 h-1.5 rounded-full bg-stone-400 animate-pulse" />
                {msg}
              </div>
            ))}
          </div>
        </div>
        <ToastContainer toasts={toasts} onDismiss={removeToast} />
      </div>
    );
  }

  return (
    <div className={`min-h-screen bg-cream ${selectedCityIds.size > 0 ? 'pb-36' : ''}`}>
      {/* Header */}
      <div className="bg-card border-b border-line">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <Link href={planTripBackHref} className="wn-btn-text flex items-center space-x-1">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
                <span>Back</span>
              </Link>
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 bg-stone-900 rounded-lg flex items-center justify-center">
                  <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-1.447-.894L15 4m0 13V4m-6 3l6-3" />
                  </svg>
                </div>
                <div className="min-w-0">
                  <h1 className="wn-h1">Trip Suggestions</h1>
                  <p className="text-sm text-muted">AI-curated destinations for your preferences</p>
                  <span className="mt-1 inline-flex rounded-full border border-line bg-cream px-2 py-1 text-xs font-medium text-ink">
                    {['ai', 'openai'].includes(dataSource) && '🤖 AI Powered'}
                    {dataSource === 'cache' && '⚡ Cached'}
                    {['mock', 'fallback', 'error_fallback'].includes(dataSource) && '📋 Sample Data'}
                    {isStreaming && ' • streaming...'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Trip Preferences Summary */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="wn-card mb-6">
          <div className="flex items-center space-x-3 mb-4">
            <div className="w-8 h-8 bg-cream rounded-lg flex items-center justify-center">
              <svg className="w-4 h-4 text-stone-800" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
            </div>
            <h2 className="wn-h2">Your Trip Preferences</h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            {destination && (
              <div className="bg-cream p-3 rounded-xl sm:col-span-2">
                <span className="text-muted text-xs uppercase tracking-wide">Destination</span>
                <p className="font-medium text-ink">{destination}</p>
              </div>
            )}
            {hasFrom && (
              <div className="bg-cream p-3 rounded-xl">
                <span className="text-muted text-xs uppercase tracking-wide">From</span>
                <p className="font-medium text-ink">{from}</p>
              </div>
            )}
            {(whenLabel || hasTripDuration || (hasStartDate && hasEndDate)) && (
              <div className="bg-cream p-3 rounded-xl">
                <span className="text-muted text-xs uppercase tracking-wide">
                  {whenLabel ? 'When' : 'Duration'}
                </span>
                <p className="font-medium text-ink">{whenLabel || `${tripDuration} days`}</p>
              </div>
            )}
            {tripBudget != null && (
              <div className="bg-cream p-3 rounded-xl">
                <span className="text-muted text-xs uppercase tracking-wide">Budget (total)</span>
                <p className="font-medium text-ink">${tripBudget.toLocaleString()}</p>
                {travelerCount > 1 && (
                  <p className="text-xs text-muted mt-0.5">
                    ≈ ${Math.round(tripBudget / travelerCount).toLocaleString()} per person
                  </p>
                )}
              </div>
            )}
            {(hasAdults || hasKids) && (
              <div className="bg-cream p-3 rounded-xl">
                <span className="text-muted text-xs uppercase tracking-wide">Travelers</span>
                <p className="font-medium text-ink">{adults + kids} people</p>
              </div>
            )}
          </div>

          {!hasFrom && !hasBudgetAmount && !hasAdults && !hasTripDuration && !(hasStartDate && hasEndDate) && (
            <p className="mt-3 text-xs text-muted">
              Only destination was provided — use{' '}
              <Link href={planTripBackHref} className="text-ink underline">
                Plan Trip
              </Link>{' '}
              to set origin, dates, budget, and travelers for more tailored suggestions.
            </p>
          )}
          
          {/* Additional Details */}
          {additionalDetails && (
            <div className="mt-4 bg-cream p-3 rounded-xl border border-line">
              <span className="text-muted text-xs uppercase tracking-wide font-medium">Additional Details</span>
              <p className="text-ink text-sm mt-1">{additionalDetails}</p>
            </div>
          )}
          
          {/* Vibes */}
          {vibes.length > 0 && (
            <div className="mt-4">
              <span className="text-muted text-xs uppercase tracking-wide">Vibes</span>
              <div className="flex flex-wrap gap-2 mt-1">
                {vibes.map((vibe) => (
                  <span key={vibe} className="wn-chip">
                    {vibe}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {isStreaming && suggestions.length > 0 && (
          <div className="wn-card mb-4 flex items-center justify-center gap-2 text-sm text-ink">
            <div className="flex gap-1">
              <span className="w-2 h-2 bg-stone-900 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="w-2 h-2 bg-stone-900 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
              <span className="w-2 h-2 bg-stone-900 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
            <span>Finding more destinations for you...</span>
          </div>
        )}

        {saveConflict && (
          <div className="wn-card mb-4 p-4 text-sm text-ink">
            <p className="mb-3">This trip is already in your saved trips.</p>
            <div className="flex flex-wrap gap-2">
              {saveConflict.tripId && (
                <a className="wn-btn-outline" href={`/my-trip/${saveConflict.tripId}`}>
                  Open saved trip
                </a>
              )}
              <button
                type="button"
                className="wn-btn"
                onClick={async () => {
                  const response = await fetch('/api/trips/saved', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ ...saveConflict.body, saveAnyway: true }),
                  });
                  if (response.ok) {
                    window.location.href = '/dashboard';
                    return;
                  }
                  setSaveConflict(null);
                }}
              >
                Save anyway
              </button>
            </div>
          </div>
        )}

        {compareSummary && (
          <CompareSummaryBlock
            summary={compareSummary}
            activeLane={activeLane}
            onLaneSelect={setActiveLane}
          />
        )}

        {drillDownView && suggestions.length > 0 && (
          <SuggestionsDrillDown
            mode={drillDownView.mode}
            countryGroups={countryGroups}
            primarySuggestion={primarySuggestion}
            suggestions={suggestions}
            compareSummary={compareSummary}
            activeLane={activeLane}
            selectedCityIds={selectedCityIds}
            onToggleCity={toggleCitySelection}
            selectedOrder={selectedOrder}
            onReorder={handleReorder}
            onSaveSelected={handleSaveSelected}
            isSavingSelection={isSavingSelection}
            tripStart={startDate}
            tripEnd={effectiveEndDate}
            travelerCount={travelerCount}
            origin={from}
            cityReasons={cityReasons}
            citiesBusy={citiesBusy}
            atCityLimit={cityCalls >= MAX_CITY_REFRESHES}
            cityNote={cityNote}
            onShowDifferent={(country) => void handleShowDifferent(country)}
            onAddMore={(country) => void handleAddMore(country)}
            onAddOwn={handleAddOwn}
          />
        )}

        {/* Trip itinerary options — unchanged save/detail cards */}
        {suggestions.length > 0 ? (
          <>
            {drillDownView && (
              <div className="flex items-center gap-3 mb-4 mt-2">
                <div className="w-8 h-8 bg-cream rounded-lg flex items-center justify-center">
                  <span className="text-sm">🗺️</span>
                </div>
                <div>
                  <h2 className="wn-h2">Trip itinerary options</h2>
                  <p className="text-sm text-muted">
                    {selectedCityIds.size > 0
                      ? 'Built from the cities you picked'
                      : 'Full AI itineraries — save or explore details below'}
                  </p>
                </div>
              </div>
            )}
          {selectedCityIds.size > 0 ? (
            <p className="text-sm text-muted mb-6">
              This trip is the cities in the bar, in that order. Saving splits the nights evenly across them. On the trip you can still drag the night chips to adjust.
            </p>
          ) : (
          <>
          {refineMessage && (
            <p className="text-sm text-ink mb-4">{refineMessage}</p>
          )}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {suggestions.map((suggestion) => (
            <div key={suggestion.id} className="trip-card wn-card overflow-hidden" style={{ padding: 0 }}>
              {/* Header */}
              <div className="p-4 border-b border-line">
                <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-start sm:gap-4">
                  <div className="w-full min-w-0 sm:flex-1">
                    {(suggestion.stops?.length ?? 0) >= 2 ? (
                      <>
                        <h3 className="text-xl font-bold text-ink leading-tight">{suggestion.destination}</h3>
                        <p className="text-sm text-muted mt-1">
                          <span className="wn-chip">
                            {suggestion.stops!.length} cities
                          </span>
                          <span className="ml-2 text-muted">
                            {suggestion.stopNights?.length === suggestion.stops!.length
                              ? suggestion.stops!.map((stop, index) => `${stop} ${suggestion.stopNights![index]}n`).join(' · ')
                              : suggestion.stops!.join(' → ')}
                          </span>
                        </p>
                      </>
                    ) : (
                      <>
                        <h3 className="text-xl font-bold text-ink leading-tight">
                          {suggestion.destination && suggestion.destination !== suggestion.city
                            ? suggestion.destination
                            : suggestion.city}
                        </h3>
                        <p className="text-sm text-muted">{suggestion.country}</p>
                      </>
                    )}
                    <p className="text-sm text-body mt-2 line-clamp-2">{suggestion.description}</p>
                  </div>
                  <div className="w-full sm:w-auto sm:text-right sm:shrink-0">
                    {suggestion.fitScore > 0 && !suggestion.hideFitScore && (
                    <div className="wn-chip is-selected mb-2">
                      {suggestion.fitScore}/100 Fit
                    </div>
                    )}
                    <div className="text-2xl font-black text-ink">
                      {formatMoney(
                        suggestionPlanTotal(suggestion, travelerCount, from, startDate, tripDuration),
                        suggestion.currency ?? 'USD'
                      )}
                    </div>
                    <div className="text-xs text-muted font-medium">
                      flights + stays + daily{travelerCount > 1 ? ` (${travelerCount} travellers)` : ''}
                    </div>
                    {travelerCount > 1 && (
                      <div className="text-xs text-muted mt-1 font-medium">
                        {formatMoney(
                          Math.round(
                            suggestionPlanTotal(suggestion, travelerCount, from, startDate, tripDuration) / travelerCount
                          ),
                          suggestion.currency ?? 'USD'
                        )} per person
                      </div>
                    )}
                    <p className="text-[10px] text-muted mt-1 max-w-[140px] ml-auto leading-tight">
                      AI estimate — verify prices before booking
                    </p>
                  </div>
                </div>

                {/* Weather & Crowds */}
                <div className="flex items-center justify-between mt-3">
                  <div className="flex items-center space-x-4">
                    <div className="text-sm text-body">
                      {suggestion.weather?.summary || 'Check the season for your dates'}
                    </div>
                    <div className={`px-2 py-1 rounded-full text-xs font-medium ${getCrowdLevelColor(suggestion.crowdLevel)}`}>
                      Crowd: {suggestion.crowdLevel}
                    </div>
                  </div>
                </div>

                {/* Sample itinerary teaser */}
                {(() => {
                  const teaser = getItineraryTeaser(suggestion);
                  if (!teaser.length) return null;
                  return (
                    <div className="mt-3 rounded-xl border border-line bg-cream p-3">
                      <div className="text-xs font-semibold uppercase tracking-wide text-muted mb-2">
                        Sample itinerary
                      </div>
                      <ul className="space-y-1.5">
                        {teaser.map((line, index) => (
                          <li
                            key={`${suggestion.id}-teaser-${index}`}
                            className="text-sm text-body flex items-start gap-2"
                          >
                            <span className="text-ink shrink-0">▸</span>
                            <span className="line-clamp-1">{line}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })()}

                {/* Price bands */}
                <div className="grid grid-cols-3 gap-2 mt-3 text-sm">
                  <div className="bg-cream p-2 rounded-xl">
                    {suggestion.localRange && suggestion.groundTravel ? (
                      <>
                        <div className="text-muted text-xs mb-1">
                          {suggestion.localRange === 'in-town' ? 'In town' : 'Getting there'}
                        </div>
                        <div className="font-semibold text-sm text-ink">
                          {formatGroundTravel(suggestion.groundTravel)}
                        </div>
                      </>
                    ) : suggestion.flightBand ? (
                      <>
                        <div className="text-muted text-xs mb-1">
                          ✈️ Airfare{travelerCount > 1 ? ` for ${travelerCount}` : ''}
                        </div>
                        <div className="font-semibold text-sm text-ink">
                          {formatMoney(suggestion.flightBand.min, suggestion.currency ?? 'USD')}-
                          {formatMoney(suggestion.flightBand.max, suggestion.currency ?? 'USD')}
                        </div>
                      </>
                    ) : null}
                  </div>
                  {(() => {
                    const hotelBand = hotelBandForPlace(
                      [suggestion.city, suggestion.country || suggestion.destination].filter(Boolean).join(', '),
                      'mid'
                    );
                    return (
                  <div className="bg-cream p-2 rounded-xl">
                    <div className="text-muted text-xs mb-1">
                      {suggestion.localRange === 'in-town' ? 'Optional hotel' : '🏨 Hotel'}
                    </div>
                    <div className="font-semibold text-sm text-ink">
                      {formatMoney(hotelBand.min, suggestion.currency ?? 'USD')}-
                      {formatMoney(hotelBand.max, suggestion.currency ?? 'USD')}/night
                    </div>
                    <div className="text-[11px] text-body line-clamp-1">{hotelBand.style} • {hotelBand.area}</div>
                  </div>
                    );
                  })()}
                  {!suggestion.localRange && (
                  <div className="bg-cream p-2 rounded-xl">
                    <div className="text-muted text-xs mb-1">🚗 Transport</div>
                    <div className="font-semibold text-sm text-ink">Included</div>
                    <div className="text-[11px] text-body line-clamp-1">Local transit + transfers (est.)</div>
                  </div>
                  )}
                </div>
              </div>

                {/* Highlights */}
              <div className="p-4 bg-cream">
                <div className="flex flex-wrap gap-2 mb-3">
                  {(suggestion.highlights ?? []).slice(0, 4).map((highlight, index) => (
                    <span
                      key={`${suggestion.id}-highlight-${index}`}
                      className="wn-chip"
                    >
                      ✨ {highlight}
                    </span>
                  ))}
                </div>

                <div className="mt-3 bg-card rounded-xl p-4 border border-line">
                  <p className="text-sm text-ink font-medium line-clamp-2">{suggestion.whyItFits}</p>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-col sm:flex-row gap-3 mt-4">
                  <button
                    onClick={async (event) => {
                      const button = event.currentTarget;
                      const originalText = button.textContent ?? 'See Details';
                      button.disabled = true;
                      button.textContent = '⏳ Loading...';
                      button.classList.add('opacity-50', 'cursor-not-allowed');

                      const params = buildTripDetailsParams(suggestion);
                      const previewPath = `/trip-details/new?${params.toString()}`;

                      try {
                        const resolvedStops = resolveStopsForSave(
                          suggestion,
                          stops,
                          startDate || '',
                          endDate || ''
                        );
                        const response = await fetch('/api/trips', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            suggestion,
                            selections: [],
                            destination: suggestion.destination,
                            startDate: startDate || undefined,
                            endDate: endDate || undefined,
                            budgetAmount: tripBudget,
                            from,
                            vibe: vibe || undefined,
                            travelers: { adults, kids },
                            stops: resolvedStops,
                          }),
                        });

                        if (response.status === 401) {
                          window.location.href = previewPath;
                          return;
                        }

                        if (!response.ok) {
                          window.location.href = previewPath;
                          return;
                        }

                        const trip = await response.json();
                        const tripId = trip.id ?? trip.trip?.id ?? 'new';
                        window.location.href = `/trip-details/${tripId}?${params.toString()}`;
                      } catch (error: unknown) {
                        console.error('Error creating trip:', error);
                        if (
                          error instanceof TypeError &&
                          error.message === 'Failed to fetch'
                        ) {
                          window.location.href = previewPath;
                          return;
                        }
                        button.disabled = false;
                        button.textContent = originalText;
                        button.classList.remove('opacity-50', 'cursor-not-allowed');
                        alert('Could not open trip details. Please try again.');
                      }
                    }}
                    className="wn-btn-outline flex-1"
                  >
                    👁️ See Details
                  </button>
                  <button
                    onClick={async (event) => {
                      const button = event.currentTarget;
                      const originalText = button.textContent;
                      button.disabled = true;
                      button.textContent = '💾 Saving...';
                      button.classList.add('opacity-50', 'cursor-not-allowed');
                      
                      try {
                        const resolvedStops = resolveStopsForSave(
                          suggestion,
                          stops,
                          startDate || '',
                          endDate || ''
                        );
                        const saveBody = {
                          destination: suggestion.destination,
                          title: searchedTripTitle(
                            searchParams.get('destination') || suggestion.destination,
                            resolvedStops
                          ),
                          budgetAmount: tripBudget,
                          estimatedCost: suggestionPlanTotal(
                            suggestion,
                            adults + kids,
                            from,
                            startDate || '',
                            tripDuration
                          ),
                          reason: suggestion.whyItFits,
                          fitScore: suggestion.fitScore,
                          bestTime: suggestion.seasonality,
                          source: 'suggestions',
                          tripDuration,
                          travelers: adults + kids,
                          adults,
                          kids,
                          startDate: startDate || undefined,
                          endDate: endDate || undefined,
                          vibe: vibe || vibes[0] || undefined,
                          additionalDetails: additionalDetails || undefined,
                          suggestion: {
                            ...suggestion,
                            tripType: tripType === 'stay-local' ? 'stay-local' : suggestion.tripType,
                            localRange: localRange ?? suggestion.localRange,
                            from,
                          },
                          from,
                          tripType: tripType === 'stay-local' ? 'stay-local' : undefined,
                          localRange,
                          originLat: (() => {
                            const raw = searchParams.get('originLat');
                            const value = raw == null || raw === '' ? NaN : Number(raw);
                            return Number.isFinite(value) ? value : undefined;
                          })(),
                          originLng: (() => {
                            const raw = searchParams.get('originLng');
                            const value = raw == null || raw === '' ? NaN : Number(raw);
                            return Number.isFinite(value) ? value : undefined;
                          })(),
                          originCountry: searchParams.get('originCountry') || undefined,
                          stops: resolvedStops,
                        };
                        const response = await fetch('/api/trips/saved', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify(saveBody),
                        });

                        if (response.ok) {
                          const result = await response.json();
                          if (button) {
                            button.textContent = '✅ Saved!';
                            button.classList.remove('bg-stone-900', 'hover:bg-stone-800');
                            button.classList.add('bg-green-600');
                          }
                          setTimeout(() => {
                            window.location.href = '/dashboard';
                          }, 1000);
                        } else if (response.status === 401) {
                          redirectToLoginForTripSave(
                            window.location.pathname + window.location.search,
                            saveBody
                          );
                        } else if (response.status === 429) {
                          const errorData = await response.json().catch(() => ({}));
                          alert(`🚫 ${errorData.error || 'Save limit reached. Please try again later.'}\n\nUpgrade to Pro to save unlimited trips!`);
                          if (button) {
                            button.disabled = false;
                            button.textContent = originalText || '💾 Save Trip';
                            button.classList.remove('opacity-50', 'cursor-not-allowed');
                          }
                        } else if (response.status === 409) {
                          const errorData = await response.json().catch(() => ({}));
                          setSaveConflict({
                            tripId: typeof errorData.tripId === 'string' ? errorData.tripId : '',
                            body: saveBody,
                          });
                          if (button) {
                            button.disabled = false;
                            button.textContent = originalText || '💾 Save Trip';
                            button.classList.remove('opacity-50', 'cursor-not-allowed');
                          }
                        } else {
                          const errorData = await response.json().catch(() => ({ error: 'Unknown error occurred' }));
                          const errorMessage = errorData.error || errorData.message || 'Failed to save trip. Please try again.';
                          alert(`❌ Error saving trip: ${errorMessage}\n\nIf this persists, please check:\n1. You are logged in\n2. Your internet connection\n3. Try refreshing the page`);
                          if (button) {
                            button.disabled = false;
                            button.textContent = originalText || '💾 Save Trip';
                            button.classList.remove('opacity-50', 'cursor-not-allowed');
                          }
                        }
                      } catch (error: any) {
                        console.error('Error saving trip:', error);
                        const errorMessage = error?.message || 'Network error. Please check your connection and try again.';
                        alert(`❌ Error saving trip: ${errorMessage}`);
                        if (button) {
                          button.disabled = false;
                          button.textContent = originalText || '💾 Save Trip';
                          button.classList.remove('opacity-50', 'cursor-not-allowed');
                        }
                      }
                    }}
                    className="wn-btn flex-1"
                  >
                    Save trip
                  </button>
                </div>
              </div>
            </div>
          ))}
          </div>
          </>
          )}
          </>
        ) : (
          <div className="text-center py-16">
            <div className="w-24 h-24 bg-card border border-line rounded-full flex items-center justify-center mx-auto mb-6">
              <svg className="w-12 h-12 text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-1.447-.894L15 4m0 13V4m-6 3l6-3" />
              </svg>
            </div>
            <h3 className="wn-h2 mb-2">No recommendations yet</h3>
            <p className="text-body mb-6 max-w-md mx-auto">
              {process.env.NEXT_PUBLIC_DEMO_MODE === "true" 
                ? "Sign in or use Preview to get AI-powered travel recommendations."
                : "We're working on finding the perfect destinations for you. This may take a moment."
              }
            </p>
            <Link
              href="/plan-trip"
              className="wn-btn"
            >
              <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
              </svg>
              Plan a New Trip
            </Link>
          </div>
        )}

        {/* Load More */}
        <div className="mt-8 text-center">
          <button
            onClick={() => {
              if (drillDownView) {
                const country = countryGroups[0]?.country;
                if (country) void handleShowDifferent(country);
                return;
              }
              handleRefresh();
            }}
            disabled={isLoading || isStreaming || citiesBusy}
            className="wn-btn disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading || isStreaming
              ? 'Finding places…'
              : citiesBusy
                ? 'Finding places…'
                : drillDownView
                  ? 'Show different places'
                  : 'Regenerate suggestions'}
          </button>
        </div>
      </div>
      <ToastContainer toasts={toasts} onDismiss={removeToast} />
    </div>
  );
}

export default function SuggestionsPageClient({
  planTripBackHref,
}: {
  planTripBackHref: string;
}) {
  const [resetKey, setResetKey] = useState(0);

  return (
    <Suspense fallback={
      <div className="min-h-screen bg-cream flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-ink mb-4"></div>
          <h2 className="text-xl font-semibold mb-2">Loading...</h2>
        </div>
      </div>
    }>
      <ErrorBoundary onReset={() => setResetKey((prev) => prev + 1)}>
        <SuggestionsContent key={resetKey} initialPlanTripBackHref={planTripBackHref} />
      </ErrorBoundary>
    </Suspense>
  );
}
