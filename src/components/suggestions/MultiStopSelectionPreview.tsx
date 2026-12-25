'use client';

import type { MultiStopSelectionPreview as PreviewData } from '@/lib/suggestion-drilldown';

function formatMoney(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString()}`;
  }
}

function crowdColor(level?: string) {
  if (level === 'Low') return 'bg-green-100 text-green-800';
  if (level === 'High') return 'bg-red-100 text-red-800';
  return 'bg-yellow-100 text-yellow-800';
}

export default function MultiStopSelectionPreview({
  preview,
  travelerCount,
}: {
  preview: PreviewData;
  travelerCount: number;
}) {
  return (
    <div className="mb-4 trip-card wn-card overflow-hidden" style={{ padding: 0 }}>
      <div className="p-4 border-b border-line bg-card">
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:items-start sm:gap-4">
          <div className="w-full min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted mb-1">
              Your multi-stop trip preview
            </p>
            <h3 className="text-xl font-bold text-ink leading-tight">{preview.routeTitle}</h3>
            <p className="text-sm text-muted mt-1">
              <span className="wn-chip">
                {preview.stops.length} cities
              </span>
              <span className="ml-2">
                {preview.nightSplit.map((n) => `${n.city} ${n.nights}n`).join(' · ')}
              </span>
            </p>
          </div>
          <div className="w-full sm:w-auto sm:text-right sm:shrink-0">
            {preview.fitScore != null && preview.fitScore > 0 && (
              <div className="wn-chip is-selected mb-2">
                {preview.fitScore}/100 Fit
              </div>
            )}
            {preview.estimatedTotal > 0 && (
              <>
                <div className="text-2xl font-black text-ink">
                  {formatMoney(preview.estimatedTotal, preview.currency)}
                </div>
                <div className="text-xs text-muted font-medium">
                  flights + stays + daily{travelerCount > 1 ? ` (${travelerCount} travellers)` : ''}
                </div>
                {travelerCount > 1 && (
                  <div className="text-xs text-muted mt-1 font-medium">
                    {formatMoney(
                      Math.round(preview.estimatedTotal / travelerCount),
                      preview.currency
                    )}{' '}
                    per person
                  </div>
                )}
              </>
            )}
            <p className="text-[10px] text-muted mt-1 max-w-[140px] ml-auto leading-tight">
              Planning estimate — verify prices before booking
            </p>
          </div>
        </div>

        {(preview.weather?.icon || preview.crowdLevel || preview.seasonality) && (
          <div className="flex flex-wrap items-center gap-3 mt-3">
            {preview.weather?.icon && (
              <div className="flex items-center gap-2 text-sm text-body">
                <span className="text-lg">{preview.weather.icon}</span>
                {preview.weather.temp != null && <span>{preview.weather.temp}°C</span>}
              </div>
            )}
            {preview.crowdLevel && (
              <div
                className={`px-2 py-1 rounded-full text-xs font-medium ${crowdColor(preview.crowdLevel)}`}
              >
                Crowd: {preview.crowdLevel}
              </div>
            )}
            {preview.seasonality && (
              <div className="text-xs text-muted">{preview.seasonality}</div>
            )}
          </div>
        )}

        {preview.sampleDays.length > 0 && (
          <div className="mt-3 rounded-xl border border-line bg-cream p-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted mb-2">
              Sample days across cities
            </div>
            <ul className="space-y-1.5">
              {preview.sampleDays.map((line, index) => (
                <li
                  key={`preview-day-${index}`}
                  className="text-sm text-body flex items-start gap-2"
                >
                  <span className="text-ink shrink-0">▸</span>
                  <span className="line-clamp-2">{line}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {(preview.flightBand || preview.hotelBand) && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3 text-sm">
            {preview.flightBand && (
              <div className="bg-cream p-2 rounded-xl">
                <div className="text-muted text-xs mb-1">✈️ Airfare</div>
                <div className="font-semibold text-sm text-ink">
                  {formatMoney(preview.flightBand.min, preview.currency)}-
                  {formatMoney(preview.flightBand.max, preview.currency)}
                </div>
              </div>
            )}
            {preview.hotelBand && (
              <div className="bg-cream p-2 rounded-xl">
                <div className="text-muted text-xs mb-1">🏨 Hotel</div>
                <div className="font-semibold text-sm text-ink">
                  {formatMoney(preview.hotelBand.min, preview.currency)}-
                  {formatMoney(preview.hotelBand.max, preview.currency)}/night
                </div>
                {(preview.hotelBand.style || preview.hotelBand.area) && (
                  <div className="text-[11px] text-muted line-clamp-1">
                    {[preview.hotelBand.style, preview.hotelBand.area].filter(Boolean).join(' • ')}
                  </div>
                )}
              </div>
            )}
            <div className="bg-cream p-2 rounded-xl hidden sm:block">
              <div className="text-muted text-xs mb-1">🚗 Transport</div>
              <div className="font-semibold text-sm text-ink">Included</div>
              <div className="text-[11px] text-body line-clamp-1">
                Local transit + transfers (est.)
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="p-4 bg-cream">
        {preview.highlights.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-3">
            {preview.highlights.slice(0, 4).map((highlight, index) => (
              <span
                key={`preview-highlight-${index}`}
                className="wn-chip"
              >
                ✨ {highlight}
              </span>
            ))}
          </div>
        )}
        {preview.whyItFits && (
          <div className="bg-card rounded-xl p-4 border border-line">
            <p className="text-sm text-ink font-medium line-clamp-3">{preview.whyItFits}</p>
          </div>
        )}
      </div>
    </div>
  );
}
