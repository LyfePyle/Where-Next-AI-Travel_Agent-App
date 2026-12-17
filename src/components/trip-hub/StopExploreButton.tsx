'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  exploreButtonLabel,
  exploreExpectation,
  explorePlaceKey,
  type ExploreStyle,
} from '@/lib/explore-style';

type Status = {
  styles: Record<string, ExploreStyle>;
  tours: Record<string, string>;
  pendingSql?: boolean;
};

export default function StopExploreButton({
  tripId,
  stopId,
  city,
  country,
  previewStyle,
}: {
  tripId: string;
  stopId: string;
  city: string;
  country: string;
  previewStyle?: ExploreStyle;
}) {
  const key = city && country ? explorePlaceKey(city, country) : '';
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tourId, setTourId] = useState<string | null>(null);
  const [style, setStyle] = useState<ExploreStyle | 'unknown'>(previewStyle ?? 'unknown');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const response = await fetch(`/api/trips/${tripId}/explore`, { credentials: 'include' });
      const body = await response.json().catch(() => ({}));
      if (cancelled || !response.ok) return;
      setStatus(body);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [tripId]);

  useEffect(() => {
    const cached = key && status?.styles ? status.styles[key] : undefined;
    const existing = key && status?.tours ? status.tours[key] : undefined;
    if (existing) setTourId(existing);
    if (cached) setStyle(cached);
    else if (previewStyle) setStyle(previewStyle);
  }, [status, key, previewStyle]);

  async function generate(anyway = false) {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/trips/${tripId}/explore`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stopId, anyway }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(typeof body.error === 'string' ? body.error : 'Could not make that route.');
        return;
      }
      if (body.style === 'none' || body.style === 'city_walk' || body.style === 'town_stroll' || body.style === 'day_outing') {
        setStyle(body.style);
      }
      if (typeof body.tourId === 'string' && body.tourId) setTourId(body.tourId);
    } catch {
      setError('Could not make that route.');
    } finally {
      setBusy(false);
    }
  }

  if (!city) return null;

  const href = tourId
    ? `/tour?load=${encodeURIComponent(tourId)}&trip_id=${encodeURIComponent(tripId)}&city=${encodeURIComponent(city)}&country=${encodeURIComponent(country)}`
    : '';

  if (tourId) {
    return (
      <div className="mt-3">
        <Link href={href} className="wn-btn-outline min-h-[44px] no-underline">
          View tour
        </Link>
      </div>
    );
  }

  if (style === 'none') {
    return (
      <div className="mt-3">
        <button
          type="button"
          className="text-sm font-medium text-ink underline underline-offset-2 disabled:opacity-60"
          disabled={busy}
          onClick={() => void generate(true)}
        >
          {busy ? 'Making a route…' : 'Show a walking route anyway'}
        </button>
        {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      </div>
    );
  }

  const label = exploreButtonLabel(style, city);
  const note = exploreExpectation(style);

  return (
    <div className="mt-3">
      <button
        type="button"
        className="wn-btn-outline min-h-[44px]"
        disabled={busy || !country}
        onClick={() => void generate(false)}
      >
        {busy ? 'Making a route…' : label}
      </button>
      {note && <p className="mt-1.5 text-xs text-muted">{note}</p>}
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
