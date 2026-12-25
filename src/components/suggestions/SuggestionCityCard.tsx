'use client';

import type { DrillDownCity } from '@/lib/suggestion-drilldown';

interface SuggestionCityCardProps {
  city: DrillDownCity;
  selected: boolean;
  onToggle: () => void;
  loading?: boolean;
}

export default function SuggestionCityCard({
  city,
  selected,
  onToggle,
  loading = false,
}: SuggestionCityCardProps) {
  const displayName = city.city || city.destination.split(',')[0].trim();
  const country = city.country;
  const preview = city.preview;

  return (
    <button
      type="button"
      onClick={onToggle}
      className="wn-card w-full text-left"
      style={
        selected
          ? { borderColor: 'var(--wn-ink)', boxShadow: '0 0 0 1px var(--wn-ink)' }
          : undefined
      }
    >
      <div>
        <div className="flex justify-between items-start gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-lg font-bold text-ink">{displayName}</h3>
              {selected && (
                <span className="wn-chip is-selected">
                  ✓ Selected
                </span>
              )}
            </div>
            {country && <p className="text-sm text-muted mt-0.5">{country}</p>}
            {(preview?.description || preview?.whyItFits) &&
            !/is one of the stops on this route\.?$/i.test(preview.description || '') ? (
              <p className="text-sm text-body mt-2 line-clamp-2">
                {preview.description || preview.whyItFits}
              </p>
            ) : null}
          </div>
          {preview?.fitScore != null && preview.fitScore > 0 && (
            <div className="wn-chip is-selected flex-shrink-0">
              {preview.fitScore}/100
            </div>
          )}
        </div>

        {preview?.highlights && preview.highlights.filter((h) => !/highlights$/i.test(h) && !/^local food$/i.test(h) && !/^getting around$/i.test(h)).length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-3">
            {preview.highlights.filter((h) => !/highlights$/i.test(h) && !/^local food$/i.test(h) && !/^getting around$/i.test(h)).slice(0, 3).map((h) => (
              <span
                key={h}
                className="wn-chip"
              >
                ✨ {h}
              </span>
            ))}
          </div>
        )}

            {preview?.hotelBand && (
          <div className="mt-3 bg-cream p-2 rounded-xl text-xs">
            <span className="text-muted">🏨 </span>
            <span className="font-semibold text-ink">
              ${preview.hotelBand.min}–${preview.hotelBand.max}/night
            </span>
            {preview.hotelBand.style && (
              <span className="text-muted ml-1">• {preview.hotelBand.style}</span>
            )}
            {preview.hotelBand.area && (
              <span className="text-muted ml-1">• {preview.hotelBand.area}</span>
            )}
          </div>
        )}
        {(loading || !preview) && !preview?.description && (
          <div className="mt-3 space-y-2" aria-hidden="true">
            <div className="h-3 rounded bg-cream" />
            <div className="h-3 w-2/3 rounded bg-cream" />
          </div>
        )}
      </div>
    </button>
  );
}
