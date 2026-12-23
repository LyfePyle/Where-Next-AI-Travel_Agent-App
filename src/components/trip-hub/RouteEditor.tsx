'use client';

import { useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import PlaceSuggestInput from '@/components/PlaceSuggestInput';
import ChoiceSheet from '@/components/trip-hub/ChoiceSheet';
import { stopFromOwnPlace } from '@/lib/city-board';
import { describeRouteChange, moveStopBy } from '@/lib/route-edit';
import {
  nightsOnStop,
  removeStopKeepEnd,
  removeStopShorten,
  type NightGift,
} from '@/lib/split-stop-nights';
import { applyStopNights } from '@/lib/split-stop-nights';
import { shortStopLabel } from '@/lib/place-names';
import { MAX_TRIP_STOPS } from '@/lib/trip-mutations';
import type { TripStop } from '@/types/trip';

export default function RouteEditor({
  stops,
  tripStart,
  onSave,
  onClose,
}: {
  stops: TripStop[];
  tripStart: string;
  onSave: (next: TripStop[]) => Promise<void>;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(stops);
  const [query, setQuery] = useState('');
  const [summary, setSummary] = useState<string | null>(null);
  const [removing, setRemoving] = useState<TripStop | null>(null);
  const [gifts, setGifts] = useState<NightGift[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const dragIdRef = useRef<string | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);

  function giftFor(id: string): number {
    return gifts.find((gift) => gift.stopId === id)?.nights ?? 0;
  }

  function setGift(id: string, nights: number) {
    setGifts((current) => {
      const next = current.filter((gift) => gift.stopId !== id);
      if (nights > 0) next.push({ stopId: id, nights });
      return next;
    });
  }

  function dropOn(targetId: string) {
    const moving = dragIdRef.current;
    if (!moving || moving === targetId) return;
    const from = draft.findIndex((stop) => stop.id === moving);
    const to = draft.findIndex((stop) => stop.id === targetId);
    if (from < 0 || to < 0) return;
    const next = draft.slice();
    const [row] = next.splice(from, 1);
    next.splice(to, 0, row);
    setDraft(next);
  }

  function stopIdAtPoint(clientY: number): string | null {
    const rows = listRef.current?.querySelectorAll<HTMLElement>('[data-stop-id]');
    if (!rows) return null;
    for (const row of rows) {
      const box = row.getBoundingClientRect();
      if (clientY >= box.top && clientY <= box.bottom) return row.dataset.stopId || null;
    }
    return null;
  }

  function onHandlePointerDown(event: PointerEvent<HTMLSpanElement>, stopId: string) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragIdRef.current = stopId;
    setDragId(stopId);
  }

  function onHandlePointerMove(event: PointerEvent<HTMLSpanElement>) {
    if (!dragIdRef.current) return;
    const targetId = stopIdAtPoint(event.clientY);
    if (targetId) dropOn(targetId);
  }

  function onHandlePointerUp() {
    dragIdRef.current = null;
    setDragId(null);
  }

  async function save(next: TripStop[]) {
    const dated = applyStopNights(next, next.map((stop) => nightsOnStop(stop)), tripStart);
    setBusy(true);
    setError(null);
    try {
      await onSave(dated);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this route.');
    } finally {
      setBusy(false);
    }
  }

  const released = removing ? nightsOnStop(removing) : 0;
  const assigned = gifts.reduce((sum, gift) => sum + gift.nights, 0);

  return (
    <div>
      <ul ref={listRef} style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {draft.map((stop, index) => (
          <li
            key={stop.id}
            data-stop-id={stop.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '8px 10px',
              background: dragId === stop.id ? '#F5F0E8' : '#fff',
              border: '1px solid #EAE3D5',
              borderRadius: 10,
            }}
          >
            <span
              aria-label={`Drag to reorder ${shortStopLabel(stop)}`}
              onPointerDown={(event) => onHandlePointerDown(event, stop.id)}
              onPointerMove={onHandlePointerMove}
              onPointerUp={onHandlePointerUp}
              onPointerCancel={onHandlePointerUp}
              style={{ color: '#A8A29E', cursor: 'grab', touchAction: 'none', minWidth: 44, minHeight: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
              title="Drag to reorder"
            >
              ⋮⋮
            </span>
            <span style={{ width: 18, fontSize: 13, color: '#78716C' }}>{index + 1}</span>
            <span style={{ flex: 1, minWidth: 0, fontSize: 15, color: '#1C1917', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {shortStopLabel(stop)}
              <span style={{ color: '#78716C', fontSize: 13 }}> · {nightsOnStop(stop)}n</span>
            </span>
            <button type="button" aria-label={`Move ${shortStopLabel(stop)} up`} disabled={index === 0} onClick={() => setDraft(moveStopBy(draft, stop.id, -1))} style={iconButton}>
              <Arrow dir="up" />
            </button>
            <button type="button" aria-label={`Move ${shortStopLabel(stop)} down`} disabled={index === draft.length - 1} onClick={() => setDraft(moveStopBy(draft, stop.id, 1))} style={iconButton}>
              <Arrow dir="down" />
            </button>
            <button
              type="button"
              aria-label={`Remove ${shortStopLabel(stop)}`}
              disabled={draft.length < 2}
              onClick={() => {
                setError(null);
                const nights = nightsOnStop(stop);
                if (nights < 1) {
                  setDraft(draft.filter((item) => item.id !== stop.id));
                  return;
                }
                const next = draft[index + 1] ?? draft[index - 1];
                setGifts(next ? [{ stopId: next.id, nights }] : []);
                setRemoving(stop);
              }}
              style={{ ...iconButton, color: '#B91C1C' }}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>

      {draft.length < MAX_TRIP_STOPS && (
        <div style={{ marginTop: 12 }}>
          <PlaceSuggestInput
            aria-label="Add a stop"
            value={query}
            onChange={setQuery}
            placeholder="+ Add a stop"
            onPick={(suggestion) => {
              const added = stopFromOwnPlace(suggestion, draft.length);
              if (!added) return;
              const last = draft[draft.length - 1];
              if (last && shortStopLabel(last).toLowerCase() === added.city?.toLowerCase()) {
                setError(`${added.city} is already the last stop.`);
                return;
              }
              setDraft([
                ...draft,
                {
                  ...added,
                  id: `stop-${Math.random().toString(36).slice(2, 9)}`,
                  nights: 3,
                },
              ]);
              setQuery('');
              setError(null);
            }}
          />
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
        <button
          type="button"
          className="wn-btn"
          disabled={busy}
          onClick={() => setSummary(describeRouteChange(stops, draft))}
        >
          Done
        </button>
        <button type="button" onClick={onClose} style={textButton}>
          Cancel
        </button>
      </div>
      {error && <p style={{ color: '#B91C1C', fontSize: 13 }}>{error}</p>}

      {summary && (
        <ChoiceSheet title="Save this route" onClose={() => setSummary(null)}>
          <p style={{ margin: '0 0 14px', fontSize: 15, color: '#1C1917', lineHeight: 1.45 }}>{summary}</p>
          <button type="button" className="wn-btn" disabled={busy} onClick={() => void save(draft)}>
            Save route
          </button>
          <button type="button" onClick={() => setSummary(null)} style={{ ...textButton, marginLeft: 12 }}>
            Back
          </button>
        </ChoiceSheet>
      )}

      {removing && (
        <ChoiceSheet title={`Remove ${shortStopLabel(removing)}`} onClose={() => setRemoving(null)}>
          <p style={{ margin: '0 0 12px', fontSize: 16, fontWeight: 600 }}>
            Remove {shortStopLabel(removing)} ({released} night{released === 1 ? '' : 's'})
          </p>
          <button
            type="button"
            className="wn-btn"
            style={{ width: '100%', whiteSpace: 'normal', textAlign: 'left' }}
            onClick={() => {
              const next = removeStopShorten(draft, removing.id, tripStart);
              if (!next) return;
              setDraft(next);
              setRemoving(null);
            }}
          >
            Shorten the trip. It ends {released} day{released === 1 ? '' : 's'} earlier.
          </button>
          <div style={{ marginTop: 14 }}>
            <p style={{ margin: '0 0 8px', fontSize: 14 }}>Keep the end date. Give these nights to other stops.</p>
            {draft
              .filter((stop) => stop.id !== removing.id)
              .map((stop) => {
                const moving = giftFor(stop.id);
                return (
                  <div key={stop.id} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <span style={{ flex: 1, fontSize: 14 }}>
                      {shortStopLabel(stop)} {nightsOnStop(stop)} → {nightsOnStop(stop) + moving}
                    </span>
                    <button type="button" disabled={moving <= 0} onClick={() => setGift(stop.id, moving - 1)} style={iconButton}>−</button>
                    <button type="button" disabled={moving >= released} onClick={() => setGift(stop.id, moving + 1)} style={iconButton}>+</button>
                  </div>
                );
              })}
            <button
              type="button"
              className="wn-btn"
              disabled={assigned !== released}
              onClick={() => {
                const next = removeStopKeepEnd(draft, removing.id, gifts, tripStart);
                if (!next) {
                  setError('Those nights do not add up.');
                  return;
                }
                setDraft(next);
                setRemoving(null);
              }}
            >
              Keep the end date
            </button>
          </div>
          <button type="button" onClick={() => setRemoving(null)} style={{ ...textButton, marginTop: 12 }}>
            Cancel
          </button>
        </ChoiceSheet>
      )}
    </div>
  );
}

function Arrow({ dir }: { dir: 'up' | 'down' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d={dir === 'up' ? 'M7 2.5 L11.5 9.5 H2.5 Z' : 'M7 11.5 L2.5 4.5 H11.5 Z'} fill="currentColor" />
    </svg>
  );
}

const textButton: CSSProperties = {
  background: 'none',
  border: 'none',
  color: '#78716C',
  fontSize: 14,
  cursor: 'pointer',
};

const iconButton: CSSProperties = {
  border: '1px solid #E7E0D4',
  background: '#fff',
  borderRadius: 6,
  minWidth: 44,
  height: 44,
  cursor: 'pointer',
  fontSize: 13,
};
