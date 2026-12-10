'use client';

import type { CompareSummary } from '@/lib/compare-summary';

interface CompareSummaryBlockProps {
  summary: CompareSummary;
  activeLane?: string | null;
  onLaneSelect?: (label: string) => void;
}

export default function CompareSummaryBlock({
  summary,
  activeLane = null,
  onLaneSelect,
}: CompareSummaryBlockProps) {
  return (
    <section className="mb-8">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-8 h-8 bg-cream rounded-lg flex items-center justify-center">
          <svg className="w-4 h-4 text-ink" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
            />
          </svg>
        </div>
        <div>
          <h2 className="wn-h2">Narrow it down</h2>
          <p className="text-sm text-muted">Three ways to use your trip — pick a lane, then explore the cards below</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {summary.options.map((option) => {
          const isActive = activeLane === option.label;
          return (
          <button
            type="button"
            key={option.label}
            onClick={() => onLaneSelect?.(option.label)}
            disabled={!onLaneSelect}
            className={`wn-card flex flex-col h-full text-left ${
              onLaneSelect ? 'cursor-pointer' : 'cursor-default'
            }`}
            style={
              isActive
                ? { borderColor: 'var(--wn-ink)', boxShadow: '0 0 0 1px var(--wn-ink)' }
                : undefined
            }
          >
            <h3 className="text-base font-bold text-ink mb-1">{option.label}</h3>
            {option.forWho && (
              <p className="text-xs text-muted mb-3">{option.forWho}</p>
            )}

            <div className="mb-3">
              <p className="text-xs font-semibold text-green-700 uppercase tracking-wide mb-1">Pros</p>
              <ul className="space-y-1">
                {option.pros.map((pro) => (
                  <li key={pro} className="text-sm text-body flex gap-2">
                    <span className="text-green-600 flex-shrink-0">+</span>
                    <span>{pro}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mb-3">
              <p className="text-xs font-semibold text-amber-700 uppercase tracking-wide mb-1">Cons</p>
              <ul className="space-y-1">
                {option.cons.map((con) => (
                  <li key={con} className="text-sm text-body flex gap-2">
                    <span className="text-amber-600 flex-shrink-0">−</span>
                    <span>{con}</span>
                  </li>
                ))}
              </ul>
            </div>

            {option.tradeoff && (
              <p className="text-xs text-body bg-cream rounded-xl p-2 mb-3 border border-line">
                <span className="font-semibold">Tradeoff: </span>
                {option.tradeoff}
              </p>
            )}

            <p className="text-sm text-body mt-auto pt-2 border-t border-line">
              <span className="font-medium text-ink">Best if: </span>
              {option.bestIf}
            </p>
            {onLaneSelect && (
              <p className="text-xs text-ink font-medium mt-2">
                {isActive ? '✓ Lane selected — cities filtered below' : 'Tap to focus this lane'}
              </p>
            )}
          </button>
        );
        })}
      </div>

      <div className="wn-card mt-4">
        <p className="text-sm text-ink font-medium">{summary.recommendation}</p>
      </div>
    </section>
  );
}
