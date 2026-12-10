'use client';

import { useState } from 'react';
import type { ItineraryBlock } from '@/types/itinerary';

export type TourDaySuggestionPayload = {
  title: string;
  summary?: string;
  theme?: string;
  stopCount: number;
  extraStopNames: string[];
  blocks: ItineraryBlock[];
};

interface TourDaySuggestionCardProps {
  title: string;
  summary?: string;
  theme?: string;
  stopCount: number;
  extraStopNames: string[];
  loading?: boolean;
  swapping?: boolean;
  error?: string | null;
  confirmOpen?: boolean;
  alternatives?: TourDaySuggestionPayload[] | null;
  hasExistingBlocks: boolean;
  onUse: () => void;
  onConfirmUse: () => void;
  onCancelConfirm: () => void;
  onDismiss: () => void;
  onSeeOthers: () => void;
  onPickAlternative: (option: TourDaySuggestionPayload) => void;
}

export default function TourDaySuggestionCard({
  title,
  summary,
  theme,
  stopCount,
  extraStopNames,
  loading,
  swapping,
  error,
  confirmOpen,
  alternatives,
  hasExistingBlocks,
  onUse,
  onConfirmUse,
  onCancelConfirm,
  onDismiss,
  onSeeOthers,
  onPickAlternative,
}: TourDaySuggestionCardProps) {
  const [pickedTitle, setPickedTitle] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="wn-card mt-2 mb-1" style={{ padding: '12px 14px' }}>
        <p className="text-xs font-medium text-[#78716C]">Looking for a walking tour…</p>
      </div>
    );
  }

  return (
    <div className="wn-card mt-2 mb-1" style={{ padding: '12px 14px' }}>
      <p className="mb-1 text-xs font-medium text-[#78716C]">Walking tour idea</p>
      <p className="text-sm font-medium text-[#1C1917]">{title}</p>
      {(theme || stopCount > 0) && (
        <p className="mt-0.5 text-xs text-[#57534E]">
          {[theme, stopCount ? `${Math.min(stopCount, 6)}-stop walk` : null]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}
      {summary && <p className="mt-1 text-sm text-[#57534E]">{summary}</p>}
      {extraStopNames.length > 0 && (
        <p className="mt-1 text-xs text-[#78716C]">
          Optional extras: {extraStopNames.join(', ')}
        </p>
      )}
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}

      {confirmOpen ? (
        <div className="mt-2">
          <p className="mb-2 text-sm text-[#1C1917]">
            {hasExistingBlocks
              ? 'Replace this day’s current plan with this walking tour? Existing blocks will be overwritten. Travel notes stay.'
              : 'Use this walking tour as this day’s plan?'}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onConfirmUse}
              className="wn-btn min-h-[44px] touch-manipulation"
            >
              Replace this day
            </button>
            <button
              type="button"
              onClick={onCancelConfirm}
              className="wn-btn-outline min-h-[44px] touch-manipulation"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onUse}
            className="wn-btn min-h-[44px] touch-manipulation"
          >
            Use this day
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="wn-btn-outline min-h-[44px] touch-manipulation"
          >
            Not now
          </button>
          <button
            type="button"
            onClick={onSeeOthers}
            disabled={swapping}
            className="wn-btn-outline min-h-[44px] touch-manipulation disabled:opacity-50"
          >
            {swapping ? 'Loading tours…' : 'See other tours'}
          </button>
        </div>
      )}

      {alternatives && alternatives.length > 0 && (
        <div className="mt-2 space-y-1">
          <p className="text-xs font-medium text-[#57534E]">Pick a different tour — still needs Accept</p>
          {alternatives.map((opt) => (
            <button
              key={opt.title}
              type="button"
              onClick={() => {
                setPickedTitle(opt.title);
                onPickAlternative(opt);
              }}
              className="block w-full rounded-xl border bg-white px-3 py-2 text-left text-sm touch-manipulation"
              style={{
                borderColor: pickedTitle === opt.title ? '#1C1917' : '#EAE3D5',
                boxShadow: pickedTitle === opt.title ? '0 0 0 1px #1C1917' : undefined,
              }}
            >
              <span className="font-medium text-[#1C1917]">{opt.title}</span>
              {opt.summary && (
                <span className="mt-0.5 block text-xs text-[#57534E]">{opt.summary}</span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
