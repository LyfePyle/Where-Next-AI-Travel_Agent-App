'use client';

import { useState } from 'react';
import RouteEditor from '@/components/trip-hub/RouteEditor';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import ChainedStopsEditor from '@/components/trip-hub/ChainedStopsEditor';
import PlaceSuggestInput from '@/components/PlaceSuggestInput';
import { confirmCityKeepingTitle } from '@/lib/place-confirmation';
import type { PlaceSuggestion } from '@/lib/place-suggest';
import StopExploreButton from '@/components/trip-hub/StopExploreButton';
import StopNightsControl from '@/components/trip-hub/StopNightsControl';
import { geocodeContextForStop } from '@/lib/trip-stops';
import { getStopPreviewForDestination, type StopPreview } from '@/lib/trip-preview';
import { nightsLabel } from '@/lib/trip-day-count';
import { nightsBetween } from '@/lib/trip-stops';
import { nightsOnStop } from '@/lib/split-stop-nights';
import type { TripStop } from '@/types/trip';

function fmt(d: string, opts?: Intl.DateTimeFormatOptions) {
  if (!d) return '—';
  try {
    return new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', opts ?? {
      day: 'numeric', month: 'long', year: 'numeric',
    });
  } catch {
    return d;
  }
}

function fmtShort(d: string) {
  return fmt(d, { day: 'numeric', month: 'short' });
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="wn-kicker mb-[0.65rem] flex items-center gap-2">
      {children}
      <span style={{ flex: 1, height: 1, background: '#EAE3D5' }} />
    </div>
  );
}

interface TripHubStopsSectionProps {
  stops: TripStop[];
  isEditing: boolean;
  draftStops: TripStop[];
  draftTripStart: string;
  onDraftTripStartChange: (start: string) => void;
  onDraftStopsChange: (stops: TripStop[]) => void;
  validationErrors: Record<string, string>;
  tripStartDate: string;
  tripEndDate: string;
  tripOverviewDescription?: string;
  stopPreviews: StopPreview[];
  tripId?: string;
  onConfirmCity?: (stops: TripStop[]) => Promise<void>;
  confirmingStopId?: string | null;
  onAdjustNights?: (stops: TripStop[]) => Promise<void>;
  onSaveRoute?: (stops: TripStop[]) => Promise<void>;
  undoVisible?: boolean;
  onUndo?: () => void;
}

export default function TripHubStopsSection({
  stops,
  isEditing,
  draftStops,
  draftTripStart,
  onDraftTripStartChange,
  onDraftStopsChange,
  validationErrors,
  tripStartDate,
  tripEndDate,
  tripOverviewDescription,
  stopPreviews,
  tripId,
  onConfirmCity,
  confirmingStopId,
  onAdjustNights,
  onSaveRoute,
  undoVisible,
  onUndo,
}: TripHubStopsSectionProps) {
  const router = useRouter();
  const [editingRoute, setEditingRoute] = useState(false);
  const displayStops = isEditing ? draftStops : stops;
  const sectionLabel = displayStops.length > 1 ? 'Your stops' : 'Destination';

  const editEndDate = draftStops[draftStops.length - 1]?.endDate ?? '';
  const editTotalNights =
    draftTripStart && editEndDate ? nightsBetween(draftTripStart, editEndDate) : 0;

  if (isEditing) {
    return (
      <div style={{ marginBottom: '1.75rem' }}>
        <SectionTitle>{sectionLabel}</SectionTitle>

        {validationErrors._form && (
          <p
            style={{
              fontSize: 13,
              color: '#B91C1C',
              background: '#FEF2F2',
              border: '1px solid #FECACA',
              borderRadius: 8,
              padding: '8px 12px',
              marginBottom: 12,
            }}
          >
            {validationErrors._form}
          </p>
        )}

        <div
          style={{
            marginBottom: 16,
            padding: '12px 14px',
            background: '#FAFAF9',
            borderRadius: 10,
            border: '1px solid #EAE3D5',
          }}
        >
          <label className="wn-kicker mb-1.5 block">
            Trip start date
          </label>
          <input
            type="date"
            value={draftTripStart}
            onChange={(e) => onDraftTripStartChange(e.target.value)}
            style={{
              width: '100%',
              maxWidth: 220,
              padding: '8px 10px',
              borderRadius: 8,
              border: '1px solid #EAE3D5',
              fontSize: 14,
            }}
          />
          {draftTripStart && editEndDate && (
            <p style={{ fontSize: 12, color: '#78716C', marginTop: 8, marginBottom: 0 }}>
              {nightsLabel(editTotalNights)} total · ends {fmtShort(editEndDate)}
            </p>
          )}
        </div>

        <ChainedStopsEditor
          stops={draftStops}
          onChange={onDraftStopsChange}
          errors={validationErrors}
        />
      </div>
    );
  }

  return (
    <div style={{ marginBottom: '1.75rem' }}>
      <div className="wn-kicker mb-[0.65rem] flex items-center gap-2">
        <span>{sectionLabel}</span>
        <span style={{ flex: 1, height: 1, background: '#EAE3D5' }} />
        {!isEditing && onSaveRoute && !editingRoute && (
          <button type="button" onClick={() => setEditingRoute(true)} className="wn-btn-outline" style={{ minHeight: 44 }}>
            Reorder, add or remove stops
          </button>
        )}
        {undoVisible && onUndo && (
          <button type="button" onClick={onUndo} className="wn-btn-outline" style={{ minHeight: 44 }}>
            Undo
          </button>
        )}
      </div>
      {editingRoute && onSaveRoute && (
        <RouteEditor
          stops={stops}
          tripStart={tripStartDate}
          onClose={() => setEditingRoute(false)}
          onSave={onSaveRoute}
        />
      )}
      {!editingRoute && (
      <>
      {stops.length > 1 && tripOverviewDescription && (
        <p
          style={{
            fontSize: 14,
            color: '#57534E',
            lineHeight: 1.5,
            marginBottom: 12,
            padding: '10px 12px',
            background: '#FAFAF9',
            borderRadius: 8,
            border: '1px solid #EAE3D5',
          }}
        >
          {tripOverviewDescription}
        </p>
      )}
      {stops.map((stop, i) => {
        const stopPreview: StopPreview | undefined = getStopPreviewForDestination(
          stopPreviews,
          stop.destination,
          i
        );
        const stopNights = nightsOnStop(stop);

        return (
          <div
            key={stop.id}
            className="wn-card"
            onClick={(event) => {
              if (isEditing || !tripId) return;
              const target = event.target as HTMLElement;
              if (target.closest('a, button, input, textarea')) return;
              router.push(`/my-trip/${tripId}/stop/${stop.id}`);
            }}
            style={{
              display: 'flex',
              gap: 14,
              alignItems: 'flex-start',
              marginBottom: 8,
              cursor: !isEditing && tripId ? 'pointer' : undefined,
            }}
          >
            <div
              style={{
                width: 30,
                height: 30,
                borderRadius: '50%',
                background: '#1C1917',
                color: '#fff',
                fontSize: 12,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                marginTop: 2,
              }}
            >
              {i + 1}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="font-serif" style={{ fontSize: 16, fontWeight: 500, marginBottom: 2 }}>
                {tripId && !isEditing ? (
                  <Link
                    href={`/my-trip/${tripId}/stop/${stop.id}`}
                    style={{ color: 'inherit', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}
                  >
                    {stop.destination}
                    <span aria-hidden="true" style={{ color: '#A8A29E', fontSize: 18, lineHeight: 1 }}>›</span>
                  </Link>
                ) : (
                  stop.destination
                )}
              </div>
              {!stop.city?.trim() && onConfirmCity && (
                <SetStopLocation
                  busy={confirmingStopId === stop.id}
                  onPick={async (suggestion) => {
                    const next = confirmCityKeepingTitle(stop, suggestion);
                    if (!next.city) return;
                    const updated = stops.map((s) => (s.id === stop.id ? next : s));
                    await onConfirmCity(updated);
                  }}
                />
              )}
              {stop.city?.trim() &&
                !stop.destination.trim().toLowerCase().startsWith(stop.city.trim().toLowerCase()) && (
                <div style={{ fontSize: 12, color: '#78716C', marginBottom: 2 }}>
                  {stop.city}
                  {stop.country ? `, ${stop.country}` : ''}
                </div>
              )}
              {stops.length > 1 &&
              ((stop.startDate && stop.endDate) || (tripStartDate && tripEndDate)) ? (
                <div style={{ fontSize: 12, color: '#78716C' }}>
                  {stop.startDate && stop.endDate
                    ? `${fmtShort(stop.startDate)} – ${fmt(stop.endDate, { day: 'numeric', month: 'short', year: 'numeric' })}`
                    : `${fmtShort(tripStartDate)} – ${fmt(tripEndDate, { day: 'numeric', month: 'short', year: 'numeric' })}`}
                </div>
              ) : null}
              {stopNights > 0 && onAdjustNights && !isEditing ? (
                <StopNightsControl
                  stops={stops}
                  stopId={stop.id}
                  tripStart={tripStartDate}
                  onSave={onAdjustNights}
                />
              ) : null}
              {stopPreview?.description && (
                <p style={{ fontSize: 13, color: '#57534E', marginTop: 8, lineHeight: 1.45 }}>
                  {stopPreview.description}
                </p>
              )}
              {stopPreview?.highlights && stopPreview.highlights.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                  {stopPreview.highlights.slice(0, 4).map((h, hi) => (
                    <span key={`${stop.id}-hl-${hi}`} className="wn-chip">
                      {h}
                    </span>
                  ))}
                </div>
              )}
              {stopPreview?.hotelBand && (
                <div style={{ fontSize: 11, color: '#78716C', marginTop: 6 }}>
                  Hotels ${stopPreview.hotelBand.min.toLocaleString()}–$
                  {stopPreview.hotelBand.max.toLocaleString()}/night
                  {stopPreview.hotelBand.area ? ` · ${stopPreview.hotelBand.area}` : ''}
                </div>
              )}
              {tripId && !isEditing && stop.city?.trim() && (
                <StopExploreButton
                  tripId={tripId}
                  stopId={stop.id}
                  city={geocodeContextForStop(stop, stops).city}
                  country={geocodeContextForStop(stop, stops).country || stop.country || ''}
                  previewStyle={stopPreview?.exploreStyle}
                />
              )}
            </div>
            {stopNights > 0 && !(onAdjustNights && !isEditing) ? (
              <div
                className="wn-meta"
                style={{
                  background: '#F5F0E8',
                  padding: '3px 8px',
                  borderRadius: 6,
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
              >
                {nightsLabel(stopNights)}
              </div>
            ) : null}
          </div>
        );
      })}
      {!isEditing && onSaveRoute && !editingRoute && (
        <button
          type="button"
          onClick={() => setEditingRoute(true)}
          className="wn-btn-outline"
          style={{ marginTop: 10, minHeight: 44 }}
        >
          + Add a stop
        </button>
      )}
      </>
      )}
    </div>
  );
}

function SetStopLocation({
  busy,
  onPick,
}: {
  busy: boolean;
  onPick: (suggestion: PlaceSuggestion) => Promise<void>;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  return (
    <div style={{ margin: '8px 0 4px' }}>
      {!open ? (
        <p style={{ fontSize: 13, color: '#92400E', margin: 0 }}>
          Where is this?{' '}
          <button
            type="button"
            onClick={() => setOpen(true)}
            style={{
              background: 'none',
              border: 'none',
              padding: 0,
              color: '#D97706',
              fontWeight: 600,
              cursor: 'pointer',
              fontSize: 13,
            }}
          >
            Set location
          </button>
        </p>
      ) : (
        <div>
          <PlaceSuggestInput
            value={query}
            onChange={(value) => {
              setQuery(value);
              setMessage(null);
            }}
            aria-label="Search for the city"
            placeholder="Search for the city"
            onPick={(suggestion) => {
              if (!suggestion.storable || !suggestion.city?.trim()) {
                setMessage('Pick a city from the list, such as Lucerne.');
                return;
              }
              setQuery(suggestion.label);
              void onPick(suggestion);
            }}
          />
          {message && (
            <p style={{ fontSize: 12, color: '#B91C1C', margin: '6px 0 0' }}>{message}</p>
          )}
          {busy && (
            <p style={{ fontSize: 12, color: '#78716C', margin: '6px 0 0' }}>Saving location…</p>
          )}
        </div>
      )}
    </div>
  );
}
