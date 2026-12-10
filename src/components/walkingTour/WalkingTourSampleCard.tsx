'use client';

import type { TourStop } from '@/hooks/useWalkingTour';
import TourMapPreview from '@/components/walkingTour/TourMapPreview';
import { MapPin } from 'lucide-react';

export type WalkingTourSampleCardProps = {
  title: string;
  location: string;
  summary: string;
  theme?: string;
  stops: TourStop[];
  loading?: boolean;
  onSelect: () => void;
};

export default function WalkingTourSampleCard({
  title,
  location,
  summary,
  theme,
  stops,
  loading = false,
  onSelect,
}: WalkingTourSampleCardProps) {
  if (loading) {
    return (
      <div className="overflow-hidden rounded-2xl border border-line bg-white">
        <div className="h-36 animate-pulse bg-cream" />
        <div className="space-y-2 p-4">
          <div className="h-4 w-2/3 animate-pulse rounded bg-cream" />
          <div className="h-3 w-full animate-pulse rounded bg-cream" />
          <div className="h-3 w-4/5 animate-pulse rounded bg-cream" />
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={!loading && stops.length === 0}
      className="group w-full overflow-hidden rounded-2xl border border-line bg-white text-left transition hover:border-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <TourMapPreview stops={stops} className="h-36 w-full" />
      <div className="p-4">
        <div className="mb-1 flex flex-wrap items-center gap-2">
          {theme ? (
            <span className="rounded-full border border-line bg-cream px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-muted">
              {theme}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1 text-xs text-muted">
            <MapPin className="h-3 w-3" />
            {location}
          </span>
        </div>
        <h3 className="mb-1 line-clamp-1 text-base font-semibold text-ink">
          {title}
        </h3>
        <p className="line-clamp-2 text-sm text-body">{summary}</p>
        <p className="mt-2 text-xs font-medium text-ink">
          {stops.length} stops · View tour →
        </p>
      </div>
    </button>
  );
}
