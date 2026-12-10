'use client';

import { useState, useRef, useCallback, useMemo, Suspense, useEffect } from 'react';
import dynamic from 'next/dynamic';
import {
  useWalkingTour,
  TOUR_STOP_CATEGORIES,
  type TourStopCategory,
} from '@/hooks/useWalkingTour';
import WalkingTourChatPanel from '@/components/walkingTour/WalkingTourChatPanel';
import WalkingTourSampleCard from '@/components/walkingTour/WalkingTourSampleCard';
import WalkingTourStopPhoto from '@/components/walkingTour/WalkingTourStopPhoto';
import AffiliateLink from '@/components/AffiliateLink';
import { CURATED_WALKING_CITIES, type CuratedWalkingCity } from '@/data/curated-walking-cities';
import {
  getCachedTourSample,
  setCachedTourSample,
} from '@/lib/walking-tour-sample-cache';
import type { TourStop } from '@/hooks/useWalkingTour';
import { MapPin, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';

const TourMap = dynamic(() => import('@/components/TourMap'), { ssr: false });

function buildMapsUrl(lat: number, lng: number, label?: string) {
  const q = label ? `${encodeURIComponent(label)}` : `${lat},${lng}`;
  return `https://www.google.com/maps/search/?api=1&query=${q}`;
}

const CATEGORY_LABELS: Record<TourStopCategory, string> = {
  food: 'Food',
  scenic: 'Scenic',
  historic: 'Historic',
  'kid-friendly': 'Kid-friendly',
};

const CATEGORY_DOT: Record<TourStopCategory, string> = {
  food: 'bg-orange-700',
  scenic: 'bg-emerald-700',
  historic: 'bg-amber-800',
  'kid-friendly': 'bg-sky-700',
};

function CategoryDot({ category }: { category: TourStopCategory }) {
  return (
    <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${CATEGORY_DOT[category]}`} aria-hidden />
  );
}

type CuratedCardState = CuratedWalkingCity & {
  title?: string;
  stops?: TourStop[];
  loading: boolean;
  error?: string;
};

type SearchTourOption = {
  title: string;
  summary: string;
  theme: string;
  stops: TourStop[];
};

async function fetchTourSample(
  city: string,
  country: string,
  preferences: string
): Promise<{ title: string; stops: TourStop[] }> {
  const cached = getCachedTourSample(city, country, preferences);
  if (cached) return { title: cached.title, stops: cached.stops };

  const res = await fetch('/api/tour/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ city, country, preferences }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error ?? `Failed to load ${city} sample`);
  }
  const title = typeof json?.data?.title === 'string' ? json.data.title : `${city} walking tour`;
  const stops = Array.isArray(json?.data?.stops) ? json.data.stops : [];
  if (!stops.length) throw new Error(`No stops returned for ${city}`);

  setCachedTourSample(city, country, { title, stops }, preferences);
  return { title, stops };
}

function WalkingTourPageInner() {
  const {
    loading,
    error,
    title,
    stops,
    activeIndex,
    activeStop,
    hasStops,
    generateOptions,
    loadTour,
    setActiveIndex,
    reset,
  } = useWalkingTour();

  const [destination, setDestination] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [preferences, setPreferences] = useState('');
  const [validateError, setValidateError] = useState<string | null>(null);
  const [placeCandidates, setPlaceCandidates] = useState<
    Array<{ place: string; country: string }>
  >([]);
  const [categoryFilter, setCategoryFilter] = useState<TourStopCategory | null>(null);
  const [curatedCards, setCuratedCards] = useState<CuratedCardState[]>(() =>
    CURATED_WALKING_CITIES.map((city) => ({ ...city, loading: true }))
  );
  const [searchOptions, setSearchOptions] = useState<SearchTourOption[]>([]);
  const [browsePhase, setBrowsePhase] = useState<'landing' | 'picking'>('landing');

  const visibleStops = useMemo(() => {
    if (!categoryFilter) return stops;
    return stops.filter((stop) => stop.categories?.includes(categoryFilter));
  }, [stops, categoryFilter]);

  const visibleActiveIndex = useMemo(() => {
    const current = stops[activeIndex];
    if (!current || visibleStops.length === 0) return 0;
    const idx = visibleStops.findIndex(
      (stop) => stop.order === current.order && stop.name === current.name
    );
    return idx >= 0 ? idx : 0;
  }, [visibleStops, stops, activeIndex]);

  useEffect(() => {
    if (!categoryFilter || visibleStops.length === 0) return;
    const current = stops[activeIndex];
    if (!current) return;
    const inVisible = visibleStops.some(
      (stop) => stop.order === current.order && stop.name === current.name
    );
    if (!inVisible) {
      const first = visibleStops[0];
      const idx = stops.findIndex(
        (stop) => stop.order === first.order && stop.name === first.name
      );
      if (idx >= 0) setActiveIndex(idx);
    }
  }, [categoryFilter, visibleStops, stops, activeIndex, setActiveIndex]);

  useEffect(() => {
    let cancelled = false;

    async function loadCurated() {
      await Promise.all(
        CURATED_WALKING_CITIES.map(async (entry) => {
          try {
            const sample = await fetchTourSample(entry.city, entry.country, entry.preferences);
            if (cancelled) return;
            setCuratedCards((prev) =>
              prev.map((card) =>
                card.id === entry.id
                  ? { ...card, loading: false, title: sample.title, stops: sample.stops }
                  : card
              )
            );
          } catch (err) {
            if (cancelled) return;
            setCuratedCards((prev) =>
              prev.map((card) =>
                card.id === entry.id
                  ? {
                      ...card,
                      loading: false,
                      error: err instanceof Error ? err.message : 'Failed to load',
                    }
                  : card
              )
            );
          }
        })
      );
    }

    void loadCurated();
    return () => {
      cancelled = true;
    };
  }, []);

  const selectVisibleStop = useCallback(
    (visibleIdx: number) => {
      const stop = visibleStops[visibleIdx];
      if (!stop) return;
      const originalIndex = stops.findIndex(
        (s) => s.order === stop.order && s.name === stop.name
      );
      if (originalIndex >= 0) setActiveIndex(originalIndex);
    },
    [visibleStops, stops, setActiveIndex]
  );

  const goNextVisible = useCallback(() => {
    if (visibleStops.length <= 1) return;
    selectVisibleStop(Math.min(visibleActiveIndex + 1, visibleStops.length - 1));
  }, [visibleStops.length, visibleActiveIndex, selectVisibleStop]);

  const goPrevVisible = useCallback(() => {
    if (visibleStops.length <= 1) return;
    selectVisibleStop(Math.max(visibleActiveIndex - 1, 0));
  }, [visibleActiveIndex, selectVisibleStop]);

  const touchStartX = useRef<number | null>(null);
  const onTouchStart = useCallback((e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  }, []);
  const onTouchEnd = useCallback(
    (e: React.TouchEvent) => {
      if (touchStartX.current == null) return;
      const dx = e.changedTouches[0].clientX - touchStartX.current;
      touchStartX.current = null;
      if (dx > 50) goPrevVisible();
      else if (dx < -50) goNextVisible();
    },
    [goNextVisible, goPrevVisible]
  );

  const openTour = useCallback(
    (payload: {
      tourTitle: string;
      tourStops: TourStop[];
      tourCity: string;
      tourCountry: string;
    }) => {
      setCity(payload.tourCity);
      setCountry(payload.tourCountry);
      setPlaceCandidates([]);
      setValidateError(null);
      setSearchOptions([]);
      setBrowsePhase('landing');
      loadTour({ title: payload.tourTitle, stops: payload.tourStops });
    },
    [loadTour]
  );

  const handlePickCurated = useCallback(
    (card: CuratedCardState) => {
      if (!card.stops?.length || !card.title) return;
      openTour({
        tourTitle: card.title,
        tourStops: card.stops,
        tourCity: card.city,
        tourCountry: card.country,
      });
    },
    [openTour]
  );

  const handlePickSearchOption = useCallback(
    (option: SearchTourOption) => {
      openTour({
        tourTitle: option.title,
        tourStops: option.stops,
        tourCity: city,
        tourCountry: country,
      });
    },
    [openTour, city, country]
  );

  const generateTourForPlace = useCallback(
    async (validatedCity: string, validatedCountry: string) => {
      setCity(validatedCity);
      setCountry(validatedCountry);
      setPlaceCandidates([]);
      setSearchOptions([]);
      setBrowsePhase('picking');

      const result = await generateOptions(
        validatedCity,
        validatedCountry,
        preferences.trim() || undefined
      );
      if (result.ok) {
        setSearchOptions(result.options);
      }
    },
    [generateOptions, preferences]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidateError(null);
    setPlaceCandidates([]);

    const trimmed = destination.trim();
    if (!trimmed) return;

    try {
      const res = await fetch('/api/places/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ destination: trimmed }),
      });
      const data = await res.json();
      if (res.status === 409 && data.ambiguous && Array.isArray(data.candidates)) {
        setPlaceCandidates(data.candidates);
        setValidateError(
          data.error || 'Multiple places match — pick one or add a country to be specific.'
        );
        return;
      }
      if (!res.ok || !data.ok) {
        setValidateError(data.error || 'Could not find that place — try being more specific.');
        return;
      }

      await generateTourForPlace(data.validated.place, data.validated.country);
    } catch {
      setValidateError('Could not validate place — try again.');
    }
  };

  const handlePickCandidate = async (place: string, country: string) => {
    setValidateError(null);
    setPlaceCandidates([]);
    setDestination(`${place}, ${country}`);
    await generateTourForPlace(place, country);
  };

  const handleReset = () => {
    reset();
    setCity('');
    setCountry('');
    setValidateError(null);
    setCategoryFilter(null);
    setPlaceCandidates([]);
    setSearchOptions([]);
    setBrowsePhase('landing');
  };

  if (hasStops && !loading) {
    const detailStop = activeStop;

    return (
      <div className="min-h-screen bg-cream pb-28 lg:pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-6xl mx-auto px-3 md:px-6 py-4 md:py-6">
          <div className="wn-tour-row flex flex-col gap-4">
            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="min-w-0">
                  <h1 className="wn-h2 truncate">
                    {title ?? 'Walking tour'}
                  </h1>
                  <p className="text-xs md:text-sm text-muted truncate">
                    {[city, country].filter(Boolean).join(', ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleReset}
                  className="shrink-0 text-sm font-medium text-ink underline underline-offset-2"
                >
                  New tour
                </button>
              </div>

              <div className="mb-3 overflow-hidden rounded-2xl border border-line bg-white">
                <div className="h-52 sm:h-64 md:h-72">
                  <TourMap
                    stops={visibleStops}
                    activeIndex={visibleActiveIndex}
                    onSelectStop={selectVisibleStop}
                  />
                </div>
              </div>

              <div className="mb-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setCategoryFilter(null)}
                  className={`wn-chip${categoryFilter === null ? ' is-selected' : ''}`}
                  aria-pressed={categoryFilter === null}
                >
                  All
                </button>
                {TOUR_STOP_CATEGORIES.map((category) => (
                  <button
                    key={category}
                    type="button"
                    onClick={() =>
                      setCategoryFilter((prev) => (prev === category ? null : category))
                    }
                    className={`wn-chip gap-2${categoryFilter === category ? ' is-selected' : ''}`}
                    aria-pressed={categoryFilter === category}
                  >
                    <CategoryDot category={category} />
                    {CATEGORY_LABELS[category]}
                  </button>
                ))}
              </div>

              {visibleStops.length === 0 ? (
                <div className="rounded-2xl border border-line bg-white p-4 text-sm text-body">
                  No stops match this filter — try another category or show all stops.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 md:gap-4">
                  <aside className="mb-3 overflow-hidden rounded-2xl border border-line bg-white md:col-span-1 md:mb-0">
                    <div className="border-b border-line px-3 py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                      Stops ({visibleStops.length})
                    </div>
                    <ul className="max-h-48 divide-y divide-[#EAE3D5] overflow-y-auto md:max-h-none">
                      {visibleStops.map((stop, i) => (
                        <li key={`${stop.order}-${stop.name}`}>
                          <button
                            type="button"
                            onClick={() => selectVisibleStop(i)}
                            className={`flex w-full items-center gap-3 px-3 py-3 text-left md:px-4 ${
                              i === visibleActiveIndex
                                ? 'wn-stop-selected text-ink'
                                : 'text-ink hover:bg-[#F5F0E8]'
                            }`}
                          >
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-medium ${
                                i === visibleActiveIndex ? 'bg-ink text-white' : 'bg-cream text-ink'
                              }`}
                            >
                              {stop.order}
                            </span>
                            <span className="truncate text-sm font-medium">{stop.name}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </aside>

                  <div
                    className="rounded-2xl border border-line bg-white p-4 md:col-span-2 md:p-6"
                    onTouchStart={onTouchStart}
                    onTouchEnd={onTouchEnd}
                  >
                    {detailStop ? (
                      <>
                        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                          <h2 className="text-lg font-semibold text-ink">{detailStop.name}</h2>
                          {detailStop.categories && detailStop.categories.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                              {detailStop.categories.map((category) => (
                                <span
                                  key={`${detailStop.order}-${category}`}
                                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-subtle"
                                >
                                  <CategoryDot category={category as TourStopCategory} />
                                  {CATEGORY_LABELS[category as TourStopCategory] ?? category}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        {city && (
                          <WalkingTourStopPhoto
                            stopName={detailStop.name}
                            city={city}
                            country={country || undefined}
                            categories={detailStop.categories}
                          />
                        )}

                        <p className="mb-4 text-sm text-body md:text-base">{detailStop.description}</p>

                        <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
                          {detailStop.known_for && (
                            <div className="rounded-xl border border-line bg-cream p-3">
                              <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                                Known for
                              </p>
                              <p className="text-sm text-ink">{detailStop.known_for}</p>
                            </div>
                          )}
                          {detailStop.best_time && (
                            <div className="rounded-xl border border-line bg-cream p-3">
                              <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                                Best time
                              </p>
                              <p className="text-sm text-ink">{detailStop.best_time}</p>
                            </div>
                          )}
                          {detailStop.time_to_spend && (
                            <div className="rounded-xl border border-line bg-cream p-3">
                              <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                                Time to spend
                              </p>
                              <p className="text-sm text-ink">{detailStop.time_to_spend}</p>
                            </div>
                          )}
                        </div>

                        <div className="bg-amber-50 border border-amber-100 rounded-lg p-3 mb-4">
                          <p className="text-xs font-medium text-amber-900 mb-1">Local tip</p>
                          <p className="text-sm text-amber-800">{detailStop.local_tip}</p>
                        </div>

                        {city && (
                          <AffiliateLink
                            type="tours"
                            destination={[detailStop.name, city, country].filter(Boolean).join(', ')}
                            className="wn-btn-outline mb-4 gap-2"
                          >
                            <span aria-hidden>🎭</span>
                            Find tours &amp; activities near here
                            <ExternalLink className="h-3.5 w-3.5" />
                          </AffiliateLink>
                        )}

                        <a
                          href={buildMapsUrl(detailStop.lat, detailStop.lng, detailStop.name)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 text-sm font-medium text-ink underline underline-offset-2"
                        >
                          <MapPin className="w-4 h-4" />
                          Open in Google Maps
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </>
                    ) : null}

                    <div className="mt-4 hidden items-center justify-between border-t border-line pt-4 md:flex">
                      <button
                        type="button"
                        onClick={goPrevVisible}
                        disabled={visibleActiveIndex === 0}
                        className="flex items-center gap-1 text-sm font-medium text-ink disabled:opacity-40"
                      >
                        <ChevronLeft className="w-5 h-5" />
                        Previous
                      </button>
                      <span className="text-sm text-muted">
                        {visibleActiveIndex + 1} / {visibleStops.length}
                      </span>
                      <button
                        type="button"
                        onClick={goNextVisible}
                        disabled={visibleActiveIndex === visibleStops.length - 1}
                        className="flex items-center gap-1 text-sm font-medium text-ink disabled:opacity-40"
                      >
                        Next
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {city && country && (
              <WalkingTourChatPanel
                city={city}
                country={country}
                tourTitle={title}
                tourStops={stops}
              />
            )}
          </div>
        </div>

        {visibleStops.length > 0 && (
          <div
            className="lg:hidden fixed inset-x-0 z-30 px-4 pointer-events-none"
            style={{ bottom: 'max(5.25rem, calc(env(safe-area-inset-bottom) + 4.5rem))' }}
          >
            <div className="pointer-events-auto mx-auto flex max-w-lg items-center justify-between gap-3 rounded-full border border-line bg-white/95 px-4 py-2.5 shadow-lg backdrop-blur">
              <button
                type="button"
                onClick={goPrevVisible}
                disabled={visibleActiveIndex === 0}
                className="flex min-h-[44px] items-center gap-1 rounded-full px-2 text-sm font-medium text-ink disabled:opacity-40"
              >
                <ChevronLeft className="h-5 w-5" />
                Prev
              </button>
              <span className="text-sm font-medium tabular-nums text-muted">
                {visibleActiveIndex + 1} / {visibleStops.length}
              </span>
              <button
                type="button"
                onClick={goNextVisible}
                disabled={visibleActiveIndex === visibleStops.length - 1}
                className="wn-btn min-h-[44px] gap-1 disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-cream p-6">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-line border-t-ink" />
        <p className="mt-4 text-body">
          {browsePhase === 'picking'
            ? 'Finding tour options for your destination…'
            : 'Building your walking tour…'}
        </p>
      </div>
    );
  }

  if (browsePhase === 'picking' && searchOptions.length > 0) {
    const locationLabel = [city, country].filter(Boolean).join(', ');
    return (
      <div className="min-h-screen bg-cream p-4 md:p-6">
        <div className="mx-auto max-w-5xl">
          <button
            type="button"
            onClick={() => {
              setSearchOptions([]);
              setBrowsePhase('landing');
            }}
            className="mb-4 text-sm font-medium text-ink underline underline-offset-2"
          >
            ← Back to browse
          </button>
          <h1 className="wn-h1 mb-1">Pick a walking tour</h1>
          <p className="mb-6 text-sm text-body">
            Sample routes for {locationLabel} — choose one to open the full map and stop guide.
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {searchOptions.map((option) => (
              <WalkingTourSampleCard
                key={`${option.title}-${option.theme}`}
                title={option.title}
                location={locationLabel}
                summary={option.summary || option.theme}
                theme={option.theme}
                stops={option.stops}
                onSelect={() => handlePickSearchOption(option)}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cream p-4 md:p-6">
      <div className="mx-auto max-w-5xl">
        <h1 className="wn-h1 mb-2">Walking tour</h1>
        <p className="mb-6 text-sm text-body">
          Browse sample routes in top tour cities, or search any destination for AI-generated options
          to pick from — no account needed.
        </p>

        <section className="mb-8">
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <h2 className="wn-h2">Popular tour cities</h2>
              <p className="text-xs text-muted">
                Curated samples — cached for a few hours after first load.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {curatedCards.map((card) => (
              <WalkingTourSampleCard
                key={card.id}
                title={card.title ?? `${card.label} walking tour`}
                location={`${card.city}, ${card.country}`}
                summary={card.error ?? card.blurb}
                theme={card.tier === 'budget' ? 'Budget-friendly' : 'Top tours'}
                stops={card.stops ?? []}
                loading={card.loading}
                onSelect={() => handlePickCurated(card)}
              />
            ))}
          </div>
        </section>

        <section>
          <h2 className="wn-h2 mb-3">Search any destination</h2>
          <form onSubmit={handleSubmit} className="wn-card mx-auto max-w-lg space-y-4">
          <div>
            <label htmlFor="destination" className="mb-1 block font-mono text-[10px] uppercase tracking-wide text-muted">
              Destination
            </label>
            <input
              id="destination"
              type="text"
              value={destination}
              onChange={(e) => {
                setDestination(e.target.value);
                setPlaceCandidates([]);
                setValidateError(null);
              }}
              placeholder="e.g. Berlin or Paris, France"
              className="wn-input"
              required
            />
            <p className="mt-1 text-xs text-muted">
              City name is enough for well-known places — add a country when needed.
            </p>
          </div>
          <div>
            <label htmlFor="preferences" className="mb-1 block font-mono text-[10px] uppercase tracking-wide text-muted">
              Preferences
            </label>
            <textarea
              id="preferences"
              value={preferences}
              onChange={(e) => setPreferences(e.target.value)}
              placeholder="e.g. Art, cafes, less crowded"
              rows={3}
              className="wn-input resize-none"
            />
          </div>
          {(validateError || error) && (
            <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{validateError || error}</p>
          )}
          {placeCandidates.length > 0 && (
            <div className="space-y-2 rounded-xl border border-line bg-cream p-3">
              <p className="font-mono text-[10px] uppercase tracking-wide text-muted">
                Did you mean
              </p>
              <div className="flex flex-col gap-2">
                {placeCandidates.map((candidate) => (
                  <button
                    key={`${candidate.place}-${candidate.country}`}
                    type="button"
                    onClick={() => handlePickCandidate(candidate.place, candidate.country)}
                    className="w-full rounded-xl border border-line bg-white px-3 py-2 text-left text-sm font-medium text-ink hover:bg-cream"
                  >
                    {candidate.place}, {candidate.country}
                  </button>
                ))}
              </div>
            </div>
          )}
          <button
            type="submit"
            className="wn-btn min-h-[44px] w-full"
          >
            Find tour options
          </button>
        </form>
        </section>
      </div>
    </div>
  );
}

export default function WalkingTourPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-cream">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-line border-t-ink" />
        </div>
      }
    >
      <WalkingTourPageInner />
    </Suspense>
  );
}
