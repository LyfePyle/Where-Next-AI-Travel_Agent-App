'use client';

import { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { parseDestinationParts } from '@/lib/parse-destination';
import { useWalkingTour } from '@/hooks/useWalkingTour';
import { MapPin, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import TourTripActions from '@/components/tour/TourTripActions';

const TourMap = dynamic(() => import('@/components/TourMap'), { ssr: false });

function buildMapsUrl(lat: number, lng: number, label?: string) {
  const q = label ? `${encodeURIComponent(label)}` : `${lat},${lng}`;
  return `https://www.google.com/maps/search/?api=1&query=${q}`;
}

function TourPageInner() {
  const {
    loading,
    error,
    title,
    stops,
    activeIndex,
    activeStop,
    hasStops,
    generate,
    goNext,
    goPrev,
    setActiveIndex,
    reset,
    loadSavedTour,
  } = useWalkingTour();

  const searchParams = useSearchParams();
  const destFromUrl = searchParams.get('destination') ?? '';
  const parsedDest = destFromUrl ? parseDestinationParts(destFromUrl) : { city: '', country: '' };
  const [city, setCity] = useState(searchParams.get('city') ?? parsedDest.city);
  const [country, setCountry] = useState(searchParams.get('country') ?? parsedDest.country);
  const [preferences, setPreferences] = useState('');
  const tripId = searchParams.get('trip_id') ?? undefined;

  const loadId = searchParams.get('load');
  useEffect(() => {
    if (loadId) loadSavedTour(loadId);
  }, [loadId, loadSavedTour]);

  /** Mobile: map vs full stop list */
  const [mobilePanel, setMobilePanel] = useState<'map' | 'stops'>('map');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!city.trim() || !country.trim()) return;
    generate(city.trim(), country.trim(), preferences.trim() || undefined, tripId);
  };

  const locationSubtitle = [searchParams.get('city'), searchParams.get('country')]
    .filter(Boolean)
    .join(', ');

  const touchStartX = useRef<number | null>(null);
  const onTouchStart = useCallback((e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  }, []);
  const onTouchEnd = useCallback(
    (e: React.TouchEvent) => {
      if (touchStartX.current == null) return;
      const dx = e.changedTouches[0].clientX - touchStartX.current;
      touchStartX.current = null;
      const threshold = 50;
      if (dx > threshold) goPrev();
      else if (dx < -threshold) goNext();
    },
    [goNext, goPrev]
  );

  const selectStopAndShowMap = (index: number) => {
    setActiveIndex(index);
    setMobilePanel('map');
  };

  const stopListDesktop = (
    <ul className="divide-y divide-[#EAE3D5]">
      {stops.map((stop, i) => (
        <li key={i}>
          <button
            type="button"
            onClick={() => setActiveIndex(i)}
            className={`flex w-full items-center gap-3 px-4 py-3 text-left ${
              i === activeIndex
                ? 'wn-stop-selected text-ink'
                : 'text-ink hover:bg-[#F5F0E8]'
            }`}
          >
            <span
              className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-sm font-medium ${
                i === activeIndex ? 'bg-ink text-white' : 'bg-cream text-ink'
              }`}
            >
              {stop.order}
            </span>
            <span className="truncate font-medium">{stop.name}</span>
          </button>
        </li>
      ))}
    </ul>
  );

  const stopListMobile = (
    <ul className="min-h-64 divide-y divide-[#EAE3D5] bg-white md:hidden">
      {stops.map((stop, i) => (
        <li key={i}>
          <button
            type="button"
            onClick={() => selectStopAndShowMap(i)}
            className={`flex w-full items-center gap-3 px-3 py-3.5 text-left ${
              i === activeIndex
                ? 'wn-stop-selected text-ink'
                : 'text-ink'
            }`}
          >
            <span
              className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                i === activeIndex ? 'bg-ink text-white' : 'bg-cream text-ink'
              }`}
            >
              {stop.order}
            </span>
            <span className="text-sm font-medium leading-snug">{stop.name}</span>
          </button>
        </li>
      ))}
    </ul>
  );

  const detailContent = activeStop ? (
    <>
      <h2 className="mb-1.5 text-base font-semibold text-ink md:mb-2 md:text-lg">{activeStop.name}</h2>
      <p className="mb-3 text-sm leading-relaxed text-body md:mb-4 md:text-base">{activeStop.description}</p>
      <div className="bg-amber-50 border border-amber-100 rounded-lg p-2.5 md:p-3 mb-3 md:mb-4">
        <p className="text-xs md:text-sm font-medium text-amber-900 mb-0.5 md:mb-1">Local tip</p>
        <p className="text-xs md:text-sm text-amber-800">{activeStop.local_tip}</p>
      </div>
      {activeStop.book_links && activeStop.book_links.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {activeStop.book_links.map((link) => (
            <a
              key={link.url}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="wn-btn-outline min-h-[44px] no-underline"
            >
              {link.partner}
            </a>
          ))}
        </div>
      )}
      <a
        href={buildMapsUrl(activeStop.lat, activeStop.lng, activeStop.name)}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 text-xs font-medium text-ink underline underline-offset-2 md:text-sm"
      >
        <MapPin className="w-4 h-4 flex-shrink-0" />
        Open in Google Maps
        <ExternalLink className="w-3.5 h-3.5 flex-shrink-0" />
      </a>
    </>
  ) : (
    <p className="text-sm text-muted">No stop selected.</p>
  );

  const navRow = (
    <div className="border-t border-line pt-3 md:mt-8 md:pt-6">
      {/* Mobile: two full-width-style tap targets */}
      <div className="flex flex-col gap-2 md:hidden">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={goPrev}
            disabled={activeIndex === 0}
            className="flex items-center justify-center gap-2 rounded-full border border-ink bg-white py-3.5 text-sm font-semibold text-ink disabled:pointer-events-none disabled:opacity-40"
            aria-label="Previous stop"
          >
            <ChevronLeft className="w-5 h-5" />
            Previous
          </button>
          <button
            type="button"
            onClick={goNext}
            disabled={activeIndex === stops.length - 1}
            className="flex items-center justify-center gap-2 rounded-full border border-ink bg-white py-3.5 text-sm font-semibold text-ink disabled:pointer-events-none disabled:opacity-40"
            aria-label="Next stop"
          >
            Next
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
        <p className="text-center text-xs tabular-nums text-muted">
          Stop {activeIndex + 1} of {stops.length}
        </p>
      </div>
      {/* Desktop: original inline nav */}
      <div className="hidden md:flex items-center justify-between">
        <button
          type="button"
          onClick={goPrev}
          disabled={activeIndex === 0}
          className="flex items-center gap-1 text-sm font-medium text-ink disabled:pointer-events-none disabled:opacity-40"
        >
          <ChevronLeft className="w-5 h-5" />
          Previous
        </button>
        <span className="text-sm tabular-nums text-muted">
          {activeIndex + 1} / {stops.length}
        </span>
        <button
          type="button"
          onClick={goNext}
          disabled={activeIndex === stops.length - 1}
          className="flex items-center gap-1 text-sm font-medium text-ink disabled:pointer-events-none disabled:opacity-40"
        >
          Next
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );

  if (hasStops && !loading) {
    return (
      <div className="min-h-screen bg-cream pb-[env(safe-area-inset-bottom)] md:p-6">
        <div className="max-w-5xl mx-auto">
          {/* —— Mobile: compact bar + Map | Stops toggle —— */}
          <div className="sticky top-0 z-20 flex flex-col gap-2 border-b border-line bg-cream/95 px-3 pb-2 pt-2 backdrop-blur-sm md:static md:hidden">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-base font-semibold leading-tight text-ink">
                  {title ?? 'Walking tour'}
                </h1>
                {locationSubtitle ? (
                  <p className="mt-0.5 truncate text-xs text-muted">{locationSubtitle}</p>
                ) : null}
                {tripId ? (
                  <TourTripActions tripId={tripId} city={city} title={title} stops={stops} stop={activeStop} />
                ) : null}
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <div className="flex rounded-full bg-white p-0.5 border border-line">
                  <button
                    type="button"
                    onClick={() => setMobilePanel('map')}
                    className={`rounded-full px-2.5 py-1.5 text-xs font-semibold ${
                      mobilePanel === 'map'
                        ? 'bg-ink text-white'
                        : 'text-muted'
                    }`}
                  >
                    Map
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobilePanel('stops')}
                    className={`rounded-full px-2.5 py-1.5 text-xs font-semibold ${
                      mobilePanel === 'stops'
                        ? 'bg-ink text-white'
                        : 'text-muted'
                    }`}
                  >
                    Stops
                  </button>
                </div>
                <button
                  type="button"
                  onClick={reset}
                  className="whitespace-nowrap text-xs font-medium text-ink underline underline-offset-2"
                >
                  New tour
                </button>
              </div>
            </div>
          </div>

          {/* —— Desktop: title row —— */}
          <div className="mb-4 hidden items-center justify-between md:flex">
            <div>
              <h1 className="wn-h2">{title ?? 'Walking tour'}</h1>
              {tripId ? (
                <TourTripActions tripId={tripId} city={city} title={title} stops={stops} stop={activeStop} />
              ) : null}
            </div>
            <button
              type="button"
              onClick={reset}
              className="text-sm font-medium text-ink underline underline-offset-2"
            >
              New tour
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 md:gap-4">
            <aside className="hidden overflow-hidden rounded-2xl border border-line bg-white md:col-span-1 md:block">
              {stopListDesktop}
            </aside>

            <div className="flex flex-col md:col-span-2 md:rounded-2xl md:border md:border-line md:bg-white md:p-6">
              {/* Single map: hidden on mobile when Stops tab; always visible on md+ */}
              <div
                className={`tour-map-shell border-b border-line md:border-b-0 ${
                  mobilePanel === 'stops' ? 'hidden md:block' : 'block'
                }`}
              >
                <TourMap stops={stops} activeIndex={activeIndex} onSelectStop={setActiveIndex} />
              </div>

              {/* Mobile: full stop list (Stops tab) */}
              <div className={mobilePanel === 'stops' ? 'md:hidden' : 'hidden'}>
                {stopListMobile}
                <p className="border-t border-line bg-white px-3 py-2 text-center text-[11px] text-muted">
                  Tap a stop to open it on the map
                </p>
              </div>

              {/* Detail + nav: mobile only when Map tab; desktop always */}
              <div
                className={`flex-1 px-3 py-3 md:px-0 md:py-0 bg-white md:bg-transparent touch-pan-y ${
                  mobilePanel === 'stops' ? 'hidden md:block' : 'block'
                }`}
                onTouchStart={onTouchStart}
                onTouchEnd={onTouchEnd}
              >
                {detailContent}
                {navRow}
                <p className="mt-3 text-center text-[11px] text-muted md:hidden">
                  Swipe left or right on the details to change stops
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-cream p-6">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-line border-t-ink" />
        <p className="mt-4 text-body">Building your walking tour…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cream p-4 md:p-6">
      <div className="max-w-md mx-auto">
        {tripId && (
          <Link
            href={`/my-trip/${tripId}`}
            className="mb-3 inline-block text-sm font-medium text-ink underline underline-offset-2"
          >
            ← Back to trip
          </Link>
        )}
        <h1 className="wn-h1 mb-2">Walking tour</h1>
        <p className="mb-6 text-sm text-body">
          {city && country
            ? `Generate a walking tour for ${city}, ${country}`
            : 'Enter a city and country to generate a 6–8 stop walking tour with local tips.'}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="city" className="mb-1 block font-mono text-[10px] uppercase tracking-wide text-muted">
              City
            </label>
            <input
              id="city"
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Paris"
              className="wn-input"
              required
            />
          </div>
          <div>
            <label htmlFor="country" className="mb-1 block font-mono text-[10px] uppercase tracking-wide text-muted">
              Country
            </label>
            <input
              id="country"
              type="text"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              placeholder="e.g. France"
              className="wn-input"
              required
            />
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
          {error && (
            <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{error}</p>
          )}
          <button
            type="submit"
            className="wn-btn min-h-[44px] w-full"
          >
            Generate tour
          </button>
        </form>
      </div>
    </div>
  );
}

export default function TourPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen flex-col items-center justify-center bg-cream p-6">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-line border-t-ink" />
        </div>
      }
    >
      <TourPageInner />
    </Suspense>
  );
}
