'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  EXPENSE_CATEGORY_LABELS,
  budgetedByCategory,
  getBudgetMode,
} from '@/lib/trip-budget';
import { nightsLabel } from '@/lib/trip-day-count';
import { nightsBetween } from '@/lib/trip-stops';
import { EXPENSE_CATEGORIES } from '@/types/trip-expense';
import TravelingExpenseTracker from '@/components/trip-hub/TravelingExpenseTracker';
import type { TripStop } from '@/types/trip';

interface TripBudgetTabProps {
  tripId: string;
  budgetAmount?: number | null;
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

  const budgeted = budgetedByCategory(budgetAmount);
  const hasBudget = typeof budgetAmount === 'number' && budgetAmount > 0;

  return (
    <div style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}>
      <p className="mb-5 text-sm leading-relaxed text-[#78716C]">
        Planning estimates for this trip. Expense logging unlocks on your start date.
      </p>

      <div className="mb-5 rounded-xl border border-[#EAE3D5] bg-white p-5 text-center">
        <div className="mb-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[#78716C]">
          Estimated budget
        </div>
        <div className="text-4xl font-bold text-[#1C1917]">
          {hasBudget ? formatUsd(budgetAmount) : 'Not set'}
        </div>
      </div>

      {hasBudget && (
        <div className="mb-5">
          <div className="mb-2 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.1em] text-[#78716C]">
            Category breakdown
            <span className="h-px flex-1 bg-[#EAE3D5]" />
          </div>
          <div className="space-y-3 rounded-xl border border-[#EAE3D5] bg-white p-4">
            {EXPENSE_CATEGORIES.map((cat) => {
              const amount = budgeted[cat];
              const pct = budgetAmount > 0 ? (amount / budgetAmount) * 100 : 0;
              return (
                <div key={cat}>
                  <div className="mb-1 flex items-center justify-between text-sm">
                    <span className="font-medium">{EXPENSE_CATEGORY_LABELS[cat]}</span>
                    <span className="font-mono text-xs">
                      {formatUsd(amount)} · {Math.round(pct)}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#F5F0E8]">
                    <div
                      className="h-2 rounded-full bg-[#1C1917]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="mb-5 rounded-xl border border-[#EAE3D5] bg-white p-4 text-sm text-[#57534E]">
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
    <form onSubmit={(event) => void save(event)} className="rounded-xl border border-[#EAE3D5] bg-white p-4">
      <h2 className="m-0 mb-3 text-lg font-medium text-[#1C1917]">Budget calculator</h2>
      <label className="block text-sm text-[#44403C]">
        Total budget (USD)
        <input
          type="number"
          min={0}
          value={total}
          onChange={(event) => setTotal(event.target.value)}
          className="mt-1 w-full min-h-[44px] rounded-lg border border-[#EAE3D5] px-3 text-base text-[#1C1917]"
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
        className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#1C1917] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-70"
      >
        {saving ? 'Saving…' : 'Save budget'}
      </button>
      {message && <p className="mt-3 mb-0 text-sm text-[#44403C]">{message}</p>}
    </form>
  );
}
