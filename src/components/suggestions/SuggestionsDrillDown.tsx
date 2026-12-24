'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { CountryStopGroup } from '@/lib/trip-stops';
import {
  citiesForGroups,
  laneFocusCountries,
  type DrillDownMode,
} from '@/lib/suggestion-drilldown';
import type { CompareSummary } from '@/lib/compare-summary';
import type { TripSuggestion } from '@/hooks/useStreamingSuggestions';
import {
  buildMultiStopSelectionPreview,
  type MultiStopSelectionPreview as PreviewData,
} from '@/lib/suggestion-drilldown';
import SuggestionCityCard from '@/components/suggestions/SuggestionCityCard';
import MultiStopSelectionPreview from '@/components/suggestions/MultiStopSelectionPreview';
import AddMorePlaces from '@/components/suggestions/AddMorePlaces';
import { cityLabel } from '@/lib/city-board';
import { reorderIds } from '@/lib/city-route';
import { selectionIsFarApart } from '@/lib/nearby-places';
import type { PlaceSuggestion } from '@/lib/place-suggest';
import type { TripStop } from '@/types/trip';

interface SuggestionsDrillDownProps {
  mode: DrillDownMode;
  countryGroups: CountryStopGroup[];
  primarySuggestion: TripSuggestion | null;
  suggestions?: TripSuggestion[];
  compareSummary: CompareSummary | null;
  activeLane: string | null;
  selectedCityIds: Set<string>;
  onToggleCity: (cityId: string) => void;
  selectedOrder: string[];
  onReorder: (ids: string[]) => void;
  onSaveSelected: () => void;
  isSavingSelection: boolean;
  tripStart: string;
  tripEnd: string;
  travelerCount: number;
  origin?: string;
  cityReasons?: Record<string, string>;
  citiesBusy?: boolean;
  atCityLimit?: boolean;
  cityNote?: string;
  onShowDifferent: (country: string) => void;
  onAddMore: (country: string) => void;
  onAddOwn: (place: PlaceSuggestion) => void;
}

export function YourTripBar({
  stops,
  onSave,
  onReorder,
  isSaving,
}: {
  stops: TripStop[];
  onSave: () => void;
  onReorder: (ids: string[]) => void;
  isSaving: boolean;
}) {
  const dragId = useRef<string | null>(null);
  if (stops.length === 0) return null;

  const moveToChip = (parent: HTMLElement, clientX: number, clientY: number) => {
    const dragged = dragId.current;
    if (!dragged) return;
    const chips = [...parent.querySelectorAll<HTMLElement>('[data-city-id]')];
    const ids = chips.map((chip) => chip.dataset.cityId || '').filter(Boolean);
    const from = ids.indexOf(dragged);
    if (from < 0) return;
    let target = from;
    chips.forEach((chip, index) => {
      const box = chip.getBoundingClientRect();
      const midX = box.left + box.width / 2;
      const midY = box.top + box.height / 2;
      const sameRow = Math.abs(clientY - midY) <= box.height;
      if (!sameRow) return;
      if (index > from && clientX > midX) target = index;
      if (index < from && clientX < midX) target = index;
    });
    if (target !== from) onReorder(reorderIds(ids, dragged, ids[target]));
  };

  return (
    <div
      className="fixed bottom-0 inset-x-0 z-30 border-t border-line bg-cream px-3 py-2"
      style={{ paddingBottom: 'max(12px, calc(env(safe-area-inset-bottom) + 12px))' }}
      data-your-trip-bar=""
    >
      <div className="max-w-7xl mx-auto flex items-center gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-xs text-muted mb-1">
            {stops.length} selected · drag to reorder
          </p>
          <div
            className="flex flex-nowrap gap-1 overflow-x-auto overscroll-x-contain pb-0.5"
            data-reorder-chips=""
          >
            {stops.map((stop, index) => {
              const name = cityLabel(stop);
              return (
                <span key={stop.id} className="inline-flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  aria-label={`Move ${name} left`}
                  disabled={index === 0}
                  className="min-h-[44px] min-w-[28px] text-sm text-ink disabled:opacity-30"
                  onClick={() => {
                    if (index === 0) return;
                    onReorder(reorderIds(stops.map((item) => item.id), stop.id, stops[index - 1].id));
                  }}
                >
                  ‹
                </button>
                <button
                  type="button"
                  data-city-id={stop.id}
                  aria-label={`Drag to reorder ${name}`}
                  className="rounded-full border border-line bg-white px-3 py-1 text-sm font-medium text-ink touch-none cursor-grab min-h-[44px] whitespace-nowrap"
                  onPointerDown={(event) => {
                    event.currentTarget.setPointerCapture(event.pointerId);
                    dragId.current = stop.id;
                  }}
                  onPointerMove={(event) => {
                    const parent = event.currentTarget.closest('[data-reorder-chips]');
                    if (!(parent instanceof HTMLElement)) return;
                    moveToChip(parent, event.clientX, event.clientY);
                  }}
                  onPointerUp={() => {
                    dragId.current = null;
                  }}
                >
                  {name}
                </button>
                <button
                  type="button"
                  aria-label={`Move ${name} right`}
                  disabled={index === stops.length - 1}
                  className="min-h-[44px] min-w-[28px] text-sm text-ink disabled:opacity-30"
                  onClick={() => {
                    if (index === stops.length - 1) return;
                    onReorder(reorderIds(stops.map((item) => item.id), stop.id, stops[index + 1].id));
                  }}
                >
                  ›
                </button>
                </span>
              );
            })}
          </div>
        </div>
        <button
          type="button"
          onClick={onSave}
          disabled={isSaving}
          className="wn-btn shrink-0 self-end disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSaving ? 'Saving...' : 'Save trip'}
        </button>
      </div>
    </div>
  );
}

function SelectionPreviewBlock({
  preview,
  travelerCount,
}: {
  preview: PreviewData | null;
  travelerCount: number;
}) {
  if (!preview) return null;
  return <MultiStopSelectionPreview preview={preview} travelerCount={travelerCount} />;
}

export default function SuggestionsDrillDown({
  mode,
  countryGroups,
  primarySuggestion,
  suggestions = [],
  compareSummary,
  activeLane,
  selectedCityIds,
  onToggleCity,
  selectedOrder,
  onReorder,
  onSaveSelected,
  isSavingSelection,
  tripStart,
  tripEnd,
  travelerCount,
  origin,
  cityReasons,
  citiesBusy = false,
  atCityLimit = false,
  cityNote = '',
  onShowDifferent,
  onAddMore,
  onAddOwn,
}: SuggestionsDrillDownProps) {
  const citiesByCountry = useMemo(
    () => citiesForGroups(countryGroups, primarySuggestion, cityReasons, suggestions),
    [countryGroups, primarySuggestion, cityReasons, suggestions]
  );

  const selectionPreview = useMemo(
    () =>
      selectedCityIds.size >= 2
        ? buildMultiStopSelectionPreview(
            countryGroups,
            selectedCityIds,
            primarySuggestion,
            tripStart,
            tripEnd,
            selectedOrder,
            { travelers: travelerCount, origin }
          )
        : null,
    [
      countryGroups,
      selectedCityIds,
      selectedOrder,
      primarySuggestion,
      tripStart,
      tripEnd,
      travelerCount,
      origin,
    ]
  );

  const allCountryNames = countryGroups.map((g) => g.country);

  const [expandedCountries, setExpandedCountries] = useState<Set<string>>(
    () => new Set(allCountryNames)
  );

  // Sync expansion when lane changes or groups load
  useEffect(() => {
    const focus = laneFocusCountries(activeLane, compareSummary);
    if (focus === null) {
      setExpandedCountries(new Set(allCountryNames));
    } else {
      const matched = allCountryNames.filter((name) =>
        focus.some(
          (f) =>
            name.toLowerCase().includes(f.toLowerCase()) ||
            f.toLowerCase().includes(name.toLowerCase())
        )
      );
      setExpandedCountries(new Set(matched.length > 0 ? matched : allCountryNames));
    }
  }, [activeLane, compareSummary, allCountryNames.join('|')]);

  const toggleCountry = (country: string) => {
    setExpandedCountries((prev) => {
      const next = new Set(prev);
      if (next.has(country)) next.delete(country);
      else next.add(country);
      return next;
    });
  };

  const selectedStops = useMemo(() => {
    const byId = new Map<string, TripStop>();
    for (const group of countryGroups) {
      for (const city of citiesByCountry.get(group.country) ?? []) {
        if (selectedCityIds.has(city.id)) byId.set(city.id, city);
      }
    }
    const ordered = selectedOrder
      .map((id) => byId.get(id))
      .filter((city): city is TripStop => Boolean(city));
    if (ordered.length === byId.size && ordered.length > 0) return ordered;
    return [...byId.values()];
  }, [countryGroups, citiesByCountry, selectedCityIds, selectedOrder]);

  const farApart = selectionIsFarApart(selectedStops);

  const renderPlaces = (country: string) => (
    <AddMorePlaces
      country={country}
      busy={citiesBusy}
      atLimit={atCityLimit}
      note={cityNote}
      onShowDifferent={() => onShowDifferent(country)}
      onAddMore={() => onAddMore(country)}
      onAddOwn={onAddOwn}
    />
  );

  const renderCityGrid = (country: string) => {
    const cities = citiesByCountry.get(country) ?? [];
    return (
      <>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 pb-1">
          {cities.map((city) => (
            <SuggestionCityCard
              key={city.id}
              city={city}
              selected={selectedCityIds.has(city.id)}
              onToggle={() => onToggleCity(city.id)}
              loading={citiesBusy}
            />
          ))}
        </div>
        {renderPlaces(country)}
      </>
    );
  };

  if (mode === 'single-country') {
    const country = countryGroups[0]?.country ?? 'Places';
    const cities = citiesByCountry.get(country) ?? [];
    return (
      <section className="mb-8">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-8 h-8 bg-cream rounded-lg flex items-center justify-center">
            <span className="text-sm">📍</span>
          </div>
          <div>
            <h2 className="wn-h2">Pick your cities</h2>
            <p className="text-sm text-muted">
              Select one or more places, then save as a single multi-stop trip
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {cities.map((city) => (
            <SuggestionCityCard
              key={city.id}
              city={city}
              selected={selectedCityIds.has(city.id)}
              onToggle={() => onToggleCity(city.id)}
              loading={citiesBusy}
            />
          ))}
        </div>
        {renderPlaces(country)}
        {farApart && (
          <p className="mt-3 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            These are far apart. Save as separate trips?
          </p>
        )}
        <SelectionPreviewBlock preview={selectionPreview} travelerCount={travelerCount} />
        <YourTripBar
          stops={selectedStops}
          onSave={onSaveSelected}
          onReorder={onReorder}
          isSaving={isSavingSelection}
        />
      </section>
    );
  }

  return (
    <section className="mb-8">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-8 h-8 bg-cream rounded-lg flex items-center justify-center">
          <span className="text-sm">🌎</span>
        </div>
        <div>
          <h2 className="wn-h2">Pick your countries & cities</h2>
          <p className="text-sm text-muted">
            Expand a country to browse its cities — tap to select, then save as one trip
          </p>
        </div>
      </div>

      <div className="space-y-3">
        {countryGroups.map((group) => {
          const isExpanded = expandedCountries.has(group.country);
          const placeCount = group.stops.length;
          const selectedInCountry = group.stops.filter((s) =>
            selectedCityIds.has(s.id)
          ).length;

          return (
            <div
              key={group.country}
              className="wn-card overflow-hidden"
              style={{ padding: 0 }}
            >
              <button
                type="button"
                onClick={() => toggleCountry(group.country)}
                className="w-full flex items-center justify-between gap-4 p-4 text-left"
                aria-expanded={isExpanded}
              >
                <div>
                  <h3 className="text-base font-bold text-ink">{group.country}</h3>
                  <p className="text-sm text-muted">
                    {placeCount} {placeCount === 1 ? 'place' : 'places'}
                    {selectedInCountry > 0 && (
                      <span className="ml-2 text-ink font-medium">
                        · {selectedInCountry} selected
                      </span>
                    )}
                  </p>
                </div>
                <svg
                  className={`w-5 h-5 text-muted flex-shrink-0 transition-transform ${
                    isExpanded ? 'rotate-180' : ''
                  }`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 9l-7 7-7-7"
                  />
                </svg>
              </button>

              {isExpanded && (
                <div className="px-4 pb-4 border-t border-line bg-cream">
                  {renderCityGrid(group.country)}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {farApart && (
        <p className="mt-4 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          These are far apart. Save as separate trips?
        </p>
      )}
      <SelectionPreviewBlock preview={selectionPreview} travelerCount={travelerCount} />
      <YourTripBar
        stops={selectedStops}
        onSave={onSaveSelected}
        onReorder={onReorder}
        isSaving={isSavingSelection}
      />
    </section>
  );
}
