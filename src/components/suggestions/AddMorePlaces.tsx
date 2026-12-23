'use client';

import { useState } from 'react';
import PlaceSuggestInput from '@/components/PlaceSuggestInput';
import type { PlaceSuggestion } from '@/lib/place-suggest';

interface AddMorePlacesProps {
  country: string;
  busy: boolean;
  atLimit: boolean;
  note: string;
  onShowDifferent: () => void;
  onAddMore: () => void;
  onAddOwn: (place: PlaceSuggestion) => void;
}

export default function AddMorePlaces({
  country,
  busy,
  atLimit,
  note,
  onShowDifferent,
  onAddMore,
  onAddOwn,
}: AddMorePlacesProps) {
  const [query, setQuery] = useState('');
  const disabled = busy || atLimit;

  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-col sm:flex-row gap-2">
        <button
          type="button"
          onClick={onShowDifferent}
          disabled={disabled}
          className="wn-btn disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {busy ? 'Finding places…' : 'Show different places'}
        </button>
        <button
          type="button"
          onClick={onAddMore}
          disabled={disabled}
          className="wn-btn-outline disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {`Add more places in ${country}`}
        </button>
      </div>
      <div>
        <p className="text-sm font-medium text-ink">Add your own</p>
        <PlaceSuggestInput
          value={query}
          onChange={setQuery}
          onPick={(place) => {
            onAddOwn(place);
            setQuery('');
          }}
          placeholder={country ? `A town in ${country}` : 'A town'}
          aria-label={`Add your own city in ${country}`}
          className="mt-1 w-full"
        />
      </div>
      {busy && (
        <p className="text-sm text-muted">Finding a few more places…</p>
      )}
      {note && <p className="text-sm text-ink">{note}</p>}
    </div>
  );
}
