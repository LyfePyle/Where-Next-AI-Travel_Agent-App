'use client';

import { useState } from 'react';
import PlaceSuggestInput from '@/components/PlaceSuggestInput';
import {
  TRAVEL_MODES,
  legWithMode,
  type HomePlace,
  type TravelMode,
  type TravelScope,
  type TripLeg,
} from '@/lib/trip-context';
import type { PlaceSuggestion } from '@/lib/place-suggest';

const SCOPE_LABEL: Record<TravelScope, string> = {
  local: 'Local',
  domestic: 'Domestic',
  international: 'International',
};

function noteRepeatsMode(note: string): boolean {
  return /^(fly|ferry|drive|train|bus)\.?$/i.test(note.trim());
}

interface TripGettingThereProps {
  originLabel: string;
  scope: TravelScope | null;
  legs: TripLeg[];
  saving: boolean;
  onOrigin: (place: HomePlace) => void;
  onMode: (legId: string, mode: TravelMode) => void;
  returnFrom?: string;
  returnNote?: string | null;
  onReturnFrom?: (place: HomePlace) => void;
}

export default function TripGettingThere({
  originLabel,
  scope,
  legs,
  saving,
  onOrigin,
  onMode,
  returnFrom,
  returnNote,
  onReturnFrom,
}: TripGettingThereProps) {
  const [editingHome, setEditingHome] = useState(false);
  const [draft, setDraft] = useState(originLabel);
  const [editingReturn, setEditingReturn] = useState(false);
  const [returnDraft, setReturnDraft] = useState(returnFrom ?? '');

  return (
    <section style={{ marginBottom: '1.75rem' }} aria-label="Getting there">
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 4 }}>
        <h2 className="wn-h2">Getting there</h2>
        {scope && (
          <span className="wn-meta">
            {SCOPE_LABEL[scope]}
          </span>
        )}
      </div>
      {legs.length > 0 && (
        <p className="wn-meta" style={{ margin: '0 0 10px' }}>
          Tap any leg to change how you travel.
        </p>
      )}

      <div className="wn-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: scope === 'local' || legs.length ? 0 : 0 }}>
          <div style={{ minWidth: 0 }}>
            <div className="wn-kicker">From</div>
            {editingHome ? (
              <div style={{ marginTop: 6, minWidth: 220 }}>
                <PlaceSuggestInput
                  aria-label="Home city for this trip"
                  value={draft}
                  onChange={setDraft}
                  onPick={(suggestion: PlaceSuggestion) => {
                    setEditingHome(false);
                    onOrigin({
                      city: suggestion.label,
                      lat: suggestion.lat,
                      lng: suggestion.lng,
                      country: suggestion.country,
                    });
                  }}
                  useIpBias
                />
              </div>
            ) : (
              <div style={{ fontSize: 15, color: '#1C1917', marginTop: 2 }}>
                {originLabel || 'Add your home city'}
              </div>
            )}
          </div>
          {!editingHome && (
            <button
              type="button"
              onClick={() => {
                setDraft(originLabel);
                setEditingHome(true);
              }}
              className="wn-btn-outline"
            >
              Change
            </button>
          )}
        </div>

        {onReturnFrom && (
          <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #EAE3D5' }}>
            <div className="wn-kicker">Fly home from</div>
            {editingReturn ? (
              <div style={{ marginTop: 6, minWidth: 220 }}>
                <PlaceSuggestInput
                  aria-label="City you fly home from"
                  value={returnDraft}
                  onChange={setReturnDraft}
                  onPick={(suggestion: PlaceSuggestion) => {
                    setEditingReturn(false);
                    onReturnFrom({
                      city: suggestion.city || suggestion.label,
                      lat: suggestion.lat,
                      lng: suggestion.lng,
                      country: suggestion.country,
                    });
                  }}
                />
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 2 }}>
                <div style={{ fontSize: 15, color: '#1C1917' }}>{returnFrom || 'Last stop'}</div>
                <button
                  type="button"
                  className="wn-btn-outline"
                  onClick={() => {
                    setReturnDraft(returnFrom ?? '');
                    setEditingReturn(true);
                  }}
                >
                  Change
                </button>
              </div>
            )}
            {returnNote && (
              <p style={{ margin: '8px 0 0', fontSize: 14, color: '#57534E' }}>{returnNote}</p>
            )}
          </div>
        )}

        {scope === 'local' && (
          <p style={{ margin: '12px 0 0', fontSize: 14, color: '#57534E' }}>
            This trip is in your city. There is no travel to book.
          </p>
        )}

        {scope == null && !originLabel && (
          <p style={{ margin: '12px 0 0', fontSize: 14, color: '#57534E' }}>
            Add your home city and this trip can suggest a ferry, drive, or flight.
          </p>
        )}

        {legs.length > 0 && (
          <ul style={{ listStyle: 'none', margin: '14px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {legs.map((leg) => (
              <li key={leg.id} style={{ borderTop: '1px solid #EAE3D5', paddingTop: 12 }}>
                <div className="wn-leg-row">
                  <div style={{ fontSize: 14, fontWeight: 600, color: '#1C1917' }}>
                    {leg.fromLabel.split(',')[0]} → {leg.toLabel.split(',')[0]}
                  </div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#57534E' }}>
                    <select
                      className="wn-leg-mode"
                      aria-label={`How you get from ${leg.fromLabel.split(',')[0]} to ${leg.toLabel.split(',')[0]}`}
                      value={leg.mode}
                      disabled={saving}
                      onChange={(event) => onMode(leg.id, event.target.value as TravelMode)}
                    >
                      {TRAVEL_MODES.map((mode) => (
                        <option key={mode.value} value={mode.value}>
                          {mode.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {leg.note && !noteRepeatsMode(leg.note) && (
                  <p style={{ margin: '6px 0 0', fontSize: 13, color: '#57534E' }}>{leg.note}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
