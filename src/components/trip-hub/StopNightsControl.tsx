'use client';

import { useState, type CSSProperties } from 'react';
import { adjustStopNights, nightsOnStop } from '@/lib/split-stop-nights';
import { shortStopLabel } from '@/lib/place-names';
import type { TripStop } from '@/types/trip';

export default function StopNightsControl({
  stops,
  stopId,
  tripStart,
  onSave,
}: {
  stops: TripStop[];
  stopId: string;
  tripStart: string;
  onSave: (next: TripStop[]) => Promise<void>;
}) {
  const stop = stops.find((item) => item.id === stopId);
  const nights = stop ? nightsOnStop(stop) : 0;
  const index = stops.findIndex((item) => item.id === stopId);
  const later = index >= 0 ? stops.slice(index + 1) : [];
  const [delta, setDelta] = useState<1 | -1 | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!stop || nights < 1) return null;

  const city = shortStopLabel(stop);
  const earlier = index > 0 ? stops.slice(0, index) : [];
  const canGiveUp = (item: TripStop) => nightsOnStop(item) > 1;
  const laterChoices = delta === 1 ? later.filter(canGiveUp) : delta === -1 ? later : [];
  const earlierChoices = delta === 1 ? earlier.filter(canGiveUp) : delta === -1 ? earlier : [];
  const balanceWith = laterChoices.length > 0 ? laterChoices : earlierChoices;
  const borrowingEarlier = laterChoices.length === 0 && balanceWith.length > 0;

  async function apply(choice: { mode: 'extend' } | { mode: 'keep'; otherStopId: string }) {
    if (delta == null) return;
    const next = adjustStopNights(stops, stopId, delta, choice, tripStart);
    if (!next) {
      setError('That stop needs to keep at least one night.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSave(next);
      setDelta(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the nights.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div onClick={(event) => event.stopPropagation()}>
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        <button
          type="button"
          aria-label={`Fewer nights in ${city}`}
          disabled={busy || nights <= 1}
          onClick={() => {
            setError(null);
            setDelta(-1);
          }}
          style={stepStyle}
        >
          −
        </button>
        <span style={{ fontSize: 13, color: '#44403C', minWidth: 64, textAlign: 'center' }}>
          {nights} night{nights === 1 ? '' : 's'}
        </span>
        <button
          type="button"
          aria-label={`More nights in ${city}`}
          disabled={busy}
          onClick={() => {
            setError(null);
            setDelta(1);
          }}
          style={stepStyle}
        >
          +
        </button>
      </div>
      {delta != null && (
        <div
          role="dialog"
          aria-label={delta > 0 ? `Add a night in ${city}` : `Take a night off ${city}`}
          style={{
            marginTop: 8,
            padding: 12,
            background: '#FFFBEB',
            border: '1px solid #FDE68A',
            borderRadius: 8,
          }}
        >
          <p style={{ margin: '0 0 8px', fontSize: 13, color: '#44403C', lineHeight: 1.45 }}>
            {delta > 0 ? `Add a night in ${city}.` : `Take a night off ${city}.`}
          </p>
          <button type="button" className="wn-btn" disabled={busy} onClick={() => void apply({ mode: 'extend' })}>
            {delta > 0
              ? `Extend the trip. Everything after ${city} moves one day later and the trip ends a day later.`
              : `Shorten the trip. Everything after ${city} moves one day earlier.`}
          </button>
          {balanceWith.length > 0 && (
            <div style={{ marginTop: 8 }}>
              <p style={{ margin: '0 0 6px', fontSize: 13, color: '#44403C' }}>
                Keep the end date.
                {delta > 0
                  ? borrowingEarlier
                    ? ' An earlier stop gives up a night.'
                    : ' A later stop gives up a night.'
                  : borrowingEarlier
                    ? ' An earlier stop gains a night.'
                    : ' A later stop gains a night.'}
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {balanceWith.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    style={choiceStyle}
                    disabled={busy}
                    onClick={() => void apply({ mode: 'keep', otherStopId: item.id })}
                  >
                    {shortStopLabel(item)}
                    {delta > 0 ? ` ${nightsOnStop(item)} → ${nightsOnStop(item) - 1}` : ` ${nightsOnStop(item)} → ${nightsOnStop(item) + 1}`}
                  </button>
                ))}
              </div>
            </div>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => setDelta(null)}
            style={{ marginTop: 8, background: 'none', border: 'none', color: '#78716C', fontSize: 13, cursor: 'pointer' }}
          >
            Cancel
          </button>
          {error && <p style={{ margin: '8px 0 0', fontSize: 12, color: '#B91C1C' }}>{error}</p>}
        </div>
      )}
    </div>
  );
}

const choiceStyle: CSSProperties = {
  border: '1px solid #E7E0D4',
  background: '#fff',
  borderRadius: 8,
  padding: '6px 10px',
  fontSize: 13,
  cursor: 'pointer',
};

const stepStyle: CSSProperties = {
  width: 28,
  height: 28,
  borderRadius: 6,
  border: '1px solid #E7E0D4',
  background: '#fff',
  cursor: 'pointer',
  fontSize: 16,
  lineHeight: 1,
};
