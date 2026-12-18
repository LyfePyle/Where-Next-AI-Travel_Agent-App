'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import ChoiceSheet from '@/components/trip-hub/ChoiceSheet';
import {
  applyPendingNights,
  nightsOnStop,
  planKeptNights,
  type NightGift,
} from '@/lib/split-stop-nights';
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
  const current = stop ? nightsOnStop(stop) : 0;
  const [pending, setPending] = useState(current);
  const [open, setOpen] = useState(false);
  const [gifts, setGifts] = useState<NightGift[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPending(current);
    setOpen(false);
  }, [current, stopId]);

  if (!stop || current < 1) return null;

  const city = shortStopLabel(stop);
  const delta = pending - current;
  const dirty = delta !== 0;
  const others = stops.filter((item) => item.id !== stopId);
  const laterCount = stops.findIndex((item) => item.id === stopId);
  const hasLater = laterCount >= 0 && laterCount < stops.length - 1;
  const dayWord = Math.abs(delta) === 1 ? 'day' : 'days';
  const nightWord = Math.abs(delta) === 1 ? 'night' : 'nights';

  function giftFor(id: string): number {
    return gifts.find((gift) => gift.stopId === id)?.nights ?? 0;
  }

  function setGift(id: string, nights: number) {
    setGifts((currentGifts) => {
      const next = currentGifts.filter((gift) => gift.stopId !== id);
      if (nights > 0) next.push({ stopId: id, nights });
      return next;
    });
  }

  async function apply(choice: { mode: 'extend' } | { mode: 'keep'; gifts: NightGift[] }) {
    const next = applyPendingNights(stops, stopId, pending, choice, tripStart);
    if (!next) {
      setError('Those nights do not add up.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSave(next);
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the nights.');
    } finally {
      setBusy(false);
    }
  }

  const assigned = gifts.reduce((sum, gift) => sum + gift.nights, 0);
  const keepReady = assigned === Math.abs(delta) && Math.abs(delta) > 0;

  return (
    <div onClick={(event) => event.stopPropagation()} style={{ marginTop: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          aria-label={`Fewer nights in ${city}`}
          disabled={busy || pending <= 1}
          onClick={() => setPending((value) => Math.max(1, value - 1))}
          style={stepStyle}
        >
          −
        </button>
        <span style={{ fontSize: 13, color: '#44403C' }}>
          {dirty ? `${current} → ${pending}` : `${current} night${current === 1 ? '' : 's'}`}
        </span>
        <button
          type="button"
          aria-label={`More nights in ${city}`}
          disabled={busy || pending >= 60}
          onClick={() => setPending((value) => Math.min(60, value + 1))}
          style={stepStyle}
        >
          +
        </button>
        {dirty && (
          <>
            <button type="button" className="wn-btn" disabled={busy} onClick={() => {
              setError(null);
              setGifts(planKeptNights(stops, stopId, delta) ?? []);
              setOpen(true);
            }}>
              Apply
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setPending(current);
                setOpen(false);
                setError(null);
              }}
              style={textButton}
            >
              Cancel
            </button>
          </>
        )}
      </div>
      {open && (
        <ChoiceSheet title={delta > 0 ? `Add nights in ${city}` : `Fewer nights in ${city}`} onClose={() => setOpen(false)}>
          <p style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 600, color: '#1C1917' }}>
            {city} {current} → {pending}
          </p>
          <button
            type="button"
            className="wn-btn"
            disabled={busy}
            style={{ width: '100%', whiteSpace: 'normal', textAlign: 'left' }}
            onClick={() => void apply({ mode: 'extend' })}
          >
            {delta > 0
              ? hasLater
                ? `Extend the trip. Everything after ${city} moves ${Math.abs(delta)} ${dayWord} later and the trip ends ${Math.abs(delta)} ${dayWord} later.`
                : `Extend the trip. It ends ${Math.abs(delta)} ${dayWord} later.`
              : hasLater
                ? `Shorten the trip. Everything after ${city} moves ${Math.abs(delta)} ${dayWord} earlier.`
                : `Shorten the trip. It ends ${Math.abs(delta)} ${dayWord} earlier.`}
          </button>
          {others.length > 0 && (delta < 0 || planKeptNights(stops, stopId, delta)) && (
            <div style={{ marginTop: 14 }}>
              <p style={{ margin: '0 0 8px', fontSize: 14, color: '#44403C' }}>
                Keep the end date.
                {delta > 0
                  ? ` Other stops give up ${Math.abs(delta)} ${nightWord}.`
                  : ` Other stops gain ${Math.abs(delta)} ${nightWord}.`}
              </p>
              {others.map((item) => {
                const have = nightsOnStop(item);
                const moving = giftFor(item.id);
                const nextNights = delta > 0 ? have - moving : have + moving;
                const maxGive = delta > 0 ? have - 1 : Math.abs(delta);
                return (
                  <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <span style={{ flex: 1, fontSize: 14, color: '#1C1917' }}>
                      {shortStopLabel(item)} {have} → {nextNights}
                    </span>
                    <button
                      type="button"
                      aria-label={`Fewer nights from ${shortStopLabel(item)}`}
                      disabled={moving <= 0}
                      onClick={() => setGift(item.id, moving - 1)}
                      style={stepStyle}
                    >
                      −
                    </button>
                    <button
                      type="button"
                      aria-label={`More nights from ${shortStopLabel(item)}`}
                      disabled={moving >= maxGive}
                      onClick={() => setGift(item.id, moving + 1)}
                      style={stepStyle}
                    >
                      +
                    </button>
                  </div>
                );
              })}
              <p style={{ margin: '0 0 8px', fontSize: 13, color: assigned === Math.abs(delta) ? '#57534E' : '#92400E' }}>
                {assigned === Math.abs(delta)
                  ? `${Math.abs(delta)} ${nightWord} placed.`
                  : assigned > Math.abs(delta)
                    ? `${assigned - Math.abs(delta)} too many.`
                    : `${Math.abs(delta) - assigned} still to place.`}
              </p>
              <button
                type="button"
                className="wn-btn"
                disabled={busy || !keepReady}
                onClick={() => void apply({ mode: 'keep', gifts })}
              >
                Keep the end date
              </button>
            </div>
          )}
          <button type="button" onClick={() => setOpen(false)} style={{ ...textButton, marginTop: 12 }}>
            Cancel
          </button>
          {error && <p style={{ margin: '8px 0 0', fontSize: 13, color: '#B91C1C' }}>{error}</p>}
        </ChoiceSheet>
      )}
    </div>
  );
}

const textButton: CSSProperties = {
  background: 'none',
  border: 'none',
  color: '#78716C',
  fontSize: 13,
  cursor: 'pointer',
  padding: 0,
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
