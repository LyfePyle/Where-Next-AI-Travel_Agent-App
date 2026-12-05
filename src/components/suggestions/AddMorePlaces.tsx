'use client';

import { useState } from 'react';
import type { NearbyPlace } from '@/lib/nearby-places';
import {
  applyConfirmedPlace,
  gateForValidation,
  type PlaceValidationBody,
} from '@/lib/place-confirmation';
import { normalizeStop } from '@/lib/trip-stops';
import type { TripStop } from '@/types/trip';

type NearbyTripContext = {
  adults: number;
  kids: number;
  vibes: string[];
  budgetAmount: number;
  tripDuration: number;
};

interface AddMorePlacesProps {
  region: string;
  /** City the traveler is already looking at, so suggestions stay in that cluster. */
  anchor?: string;
  existingNames: string[];
  context: NearbyTripContext;
  onAddStop: (stop: TripStop) => void;
}

export default function AddMorePlaces({
  region,
  anchor,
  existingNames,
  context,
  onAddStop,
}: AddMorePlacesProps) {
  const [places, setPlaces] = useState<NearbyPlace[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [signIn, setSignIn] = useState(false);

  async function loadNearby() {
    if (loading) return;
    setLoading(true);
    setError('');
    setSignIn(false);
    try {
      const res = await fetch('/api/suggestions/nearby', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          region,
          country: region,
          anchor: anchor || region,
          existingPlaces: existingNames,
          adults: context.adults,
          kids: context.kids,
          vibes: context.vibes,
          budgetAmount: context.budgetAmount,
          tripDuration: context.tripDuration,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        places?: NearbyPlace[];
        error?: string;
        signIn?: boolean;
      };
      if (!res.ok) {
        setError(data.error || 'Could not load nearby places.');
        setSignIn(Boolean(data.signIn));
        return;
      }
      setPlaces(data.places ?? []);
    } catch {
      setError('Network error. Try again.');
    } finally {
      setLoading(false);
    }
  }

  async function addPlace(place: NearbyPlace) {
    if (adding) return;
    setAdding(place.name);
    setError('');
    try {
      const res = await fetch('/api/places/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ place: place.name, country: place.country }),
      });
      const result = (await res.json().catch(() => ({}))) as PlaceValidationBody;
      const gate = gateForValidation(result, place.name);
      const draft = normalizeStop(
        {
          id: `nearby-${place.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          destination: `${place.name}, ${place.country}`,
          city: place.name,
          country: place.country,
          order: 0,
        },
        0
      );
      if (!draft) return;

      // Photon often labels overseas territories as the parent country
      // (Moorea → France). Keep the region the traveler is browsing so the
      // stop stays in this group; coords still come from the geocoder.
      const keepRegion = (confirmed: TripStop): TripStop => {
        const country = place.country.trim() || confirmed.country;
        return {
          ...confirmed,
          country,
          destination: [confirmed.city || place.name, country].filter(Boolean).join(', '),
        };
      };

      // Pin only a confident match. An ambiguous hit is added with no
      // coordinates; save runs the same check and still skips the pin.
      if (gate.type === 'confident') {
        onAddStop(keepRegion(applyConfirmedPlace(draft, gate.place)));
      } else {
        onAddStop(draft);
      }
    } catch {
      setError(`Could not confirm "${place.name}".`);
    } finally {
      setAdding(null);
    }
  }

  return (
    <div className="mt-3 pt-3 border-t border-gray-200">
      {places === null ? (
        <button
          type="button"
          onClick={loadNearby}
          disabled={loading}
          className="text-sm font-medium text-purple-700 hover:text-purple-900 disabled:opacity-60"
        >
          {loading ? 'Finding nearby places…' : `+ Add more places in ${region}`}
        </button>
      ) : places.length === 0 ? (
        <p className="text-sm text-gray-600">No extra places found for this region.</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {places.map((place) => {
            const fold = (value: string) =>
              value
                .trim()
                .toLowerCase()
                .replace(/['’]/g, '')
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '');
            const already = existingNames.some((n) => fold(n) === fold(place.name));
            return (
              <button
                key={`${place.name}|${place.country}`}
                type="button"
                disabled={already || adding === place.name}
                onClick={() => addPlace(place)}
                title={place.reason}
                className={`rounded-full px-3 py-1.5 text-sm border transition-colors ${
                  already
                    ? 'border-purple-300 bg-purple-50 text-purple-800'
                    : 'border-gray-300 bg-white text-gray-900 hover:border-purple-400'
                } disabled:opacity-60`}
              >
                {adding === place.name ? 'Adding…' : place.name}
              </button>
            );
          })}
        </div>
      )}
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      {signIn && (
        <p className="mt-1 text-sm text-gray-700">
          <a href="/auth/login?redirectTo=/suggestions" className="underline">
            Sign in
          </a>{' '}
          to keep adding places.
        </p>
      )}
    </div>
  );
}
