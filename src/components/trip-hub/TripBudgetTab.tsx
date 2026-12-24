'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  EXPENSE_CATEGORY_LABELS,
  breakdownWithEstimates,
  getBudgetMode,
} from '@/lib/trip-budget';
import { nightsLabel } from '@/lib/trip-day-count';
import { nightsBetween } from '@/lib/trip-stops';
import { EXPENSE_CATEGORIES } from '@/types/trip-expense';
import TravelingExpenseTracker from '@/components/trip-hub/TravelingExpenseTracker';
import BudgetFitBanner from '@/components/trip-hub/BudgetFitBanner';
import { budgetLeftoverUsd, type BudgetFitState } from '@/lib/budget-fit';
import type { TripStop } from '@/types/trip';

interface TripBudgetTabProps {
  tripId: string;
  budgetAmount?: number | null;
  hotelEstimate?: number | null;
  flightEstimate?: number | null;
  hotelNote?: string | null;
  dailyEstimate?: number | null;
  fitState?: BudgetFitState | null;
  fitBusy?: boolean;
  onRaiseBudget?: () => void;
  onShorten?: () => void;
  onBudgetStays?: () => void;
  startDate?: string | null;
  stops: TripStop[];
  adults?: number;
  kids?: number;
}

function formatUsd(n: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);
}

export default function TripBudgetTab({
  tripId,
  budgetAmount,
  hotelEstimate,
  flightEstimate,
  hotelNote,
  dailyEstimate,
  fitState,
  fitBusy,
  onRaiseBudget,
  onShorten,
  onBudgetStays,
  startDate,
  stops,
  adults = 1,
  kids = 0,
}: TripBudgetTabProps) {
  const mode = getBudgetMode(startDate, stops);

  if (mode === 'traveling') {
    return (
      <div>
        <p className="mb-5 text-sm leading-relaxed text-[#78716C]">
          Your trip has started — log spending against your saved budget. Remaining uses the
          amount you saved on this trip, not the AI estimate.
        </p>
        <TravelingExpenseTracker tripId={tripId} budgetAmount={budgetAmount} />
      </div>
    );
  }

  const budgeted = breakdownWithEstimates(budgetAmount, {
    hotel: hotelEstimate,
    flights: flightEstimate,
  });
  if (dailyEstimate != null && dailyEstimate > 0) {
    budgeted.food = Math.round(dailyEstimate * 0.6);
    budgeted.activities = Math.round(dailyEstimate * 0.25);
    budgeted.other = Math.max(0, Math.round(dailyEstimate) - budgeted.food - budgeted.activities);
  } else {
    budgeted.food = 0;
    budgeted.activities = 0;
    budgeted.other = 0;
  }
  const hasBudget = typeof budgetAmount === 'number' && budgetAmount > 0;
  const planTotal = Math.round((hotelEstimate ?? 0) + (flightEstimate ?? 0) + (dailyEstimate ?? 0));
  const leftover = budgetLeftoverUsd(budgetAmount, planTotal);

  return (
    <div>
      <p className="mb-5 text-sm leading-relaxed text-[#78716C]">
        Planning estimates for this trip. Expense logging unlocks on your start date.
      </p>
      {fitState && onRaiseBudget && onShorten && onBudgetStays ? (
        <BudgetFitBanner
          state={fitState}
          busy={fitBusy}
          onRaiseBudget={onRaiseBudget}
          onShorten={onShorten}
          onBudgetStays={onBudgetStays}
        />
      ) : hotelNote ? (
        <p className="mb-5 text-sm text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-3 py-2.5">
          {hotelNote}
        </p>
      ) : null}

      <div className="wn-card mb-5 text-center">
        <div className="wn-kicker mb-1">
          Your budget
        </div>
        <div className="text-4xl font-bold text-[#1C1917]">
          {hasBudget ? formatUsd(budgetAmount) : 'Not set'}
        </div>
        {(hotelEstimate || flightEstimate || dailyEstimate) && (
          <p className="mt-2 mb-0 text-sm text-[#57534E]">
            Plan estimate{' '}
            {formatUsd(planTotal)}
            {flightEstimate ? ` · flights for ${Math.max(1, adults + kids)}` : ''}
          </p>
        )}
        {leftover != null && leftover > 0 && (
          <p className="mt-2 mb-0 text-sm text-[#57534E]">
            About {formatUsd(leftover)} left over after this plan.
          </p>
        )}
      </div>

      {hasBudget && (
        <div className="mb-5">
          <div className="wn-kicker mb-2 flex items-center gap-2">
            Category breakdown
            <span className="h-px flex-1 bg-[#EAE3D5]" />
          </div>
          <div className="wn-card space-y-3">
            {EXPENSE_CATEGORIES.map((cat) => {
              const amount = budgeted[cat];
              const pct = budgetAmount > 0 ? (amount / budgetAmount) * 100 : 0;
              const bar = Math.min(100, Math.max(0, pct));
              const travelers = Math.max(1, adults + kids);
              const label =
                cat === 'flights' && flightEstimate != null && flightEstimate > 0
                  ? `Flights for ${travelers}, est.`
                  : EXPENSE_CATEGORY_LABELS[cat];
              return (
                <div key={cat}>
                  <div className="mb-1 flex items-center justify-between text-sm">
                    <span className="font-medium">{label}</span>
                    <span className="wn-meta">
                      {formatUsd(amount)} · {Math.round(pct)}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#F5F0E8]">
                    <div
                      className="h-2 rounded-full bg-[#1C1917]"
                      style={{ width: `${bar}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="wn-card mb-5 text-sm text-[#57534E]">
        These figures are estimates to help you plan. Actual costs vary by season, booking
        timing, and how you travel. Remaining during the trip subtracts logged expenses from
        your saved budget — not the AI estimated total.
      </div>

      <BudgetCalculator
        tripId={tripId}
        budgetAmount={budgetAmount}
        startDate={startDate}
        stops={stops}
        adults={adults}
        kids={kids}
      />
    </div>
  );
}

function BudgetCalculator({
  tripId,
  budgetAmount,
  startDate,
  stops,
  adults,
  kids,
}: {
  tripId: string;
  budgetAmount?: number | null;
  startDate?: string | null;
  stops: TripStop[];
  adults: number;
  kids: number;
}) {
  const router = useRouter();
  const end = stops[stops.length - 1]?.endDate || '';
  const nights = startDate && end ? nightsBetween(startDate, end) : 0;
  const travelers = Math.max(1, adults + kids);
  const [total, setTotal] = useState(
    typeof budgetAmount === 'number' && budgetAmount > 0 ? String(Math.round(budgetAmount)) : ''
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const amount = Math.max(0, Math.round(Number(total) || 0));
  const perNight = nights > 0 && amount > 0 ? Math.round(amount / nights) : null;
  const perPerson = amount > 0 ? Math.round(amount / travelers) : null;

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      const response = await fetch(`/api/trips/${tripId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ budget_amount: amount > 0 ? amount : null }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Could not save this budget.');
      }
      setMessage('Budget saved on this trip.');
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not save this budget.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(event) => void save(event)} className="wn-card">
      <h2 className="m-0 mb-3 font-serif text-lg font-medium text-[#1C1917]">Budget calculator</h2>
      <label className="block text-sm text-[#44403C]">
        Total budget (USD)
        <input
          type="number"
          min={0}
          value={total}
          onChange={(event) => setTotal(event.target.value)}
          className="wn-input mt-1"
        />
      </label>
      <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
        <div>
          <div className="text-[#78716C]">Per night</div>
          <div className="font-semibold">{perNight != null ? formatUsd(perNight) : '—'}</div>
        </div>
        <div>
          <div className="text-[#78716C]">Per person</div>
          <div className="font-semibold">{perPerson != null ? formatUsd(perPerson) : '—'}</div>
        </div>
      </div>
      <p className="mt-3 mb-0 text-xs text-[#78716C]">
        {nights > 0 ? nightsLabel(nights) : 'Add dates to split this by night'}
        {` · ${travelers} ${travelers === 1 ? 'traveller' : 'travellers'}`}
      </p>
      <button
        type="submit"
        disabled={saving}
        className="wn-btn mt-4 disabled:opacity-70"
      >
        {saving ? 'Saving…' : 'Save budget'}
      </button>
      {message && <p className="mt-3 mb-0 text-sm text-[#44403C]">{message}</p>}
    </form>
  );
}
