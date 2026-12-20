'use client';

import {
  budgetFitHeadline,
  type BudgetFitState,
} from '@/lib/budget-fit';

function money(amount: number) {
  return `$${Math.round(amount).toLocaleString('en-US')}`;
}

export default function BudgetFitBanner({
  state,
  busy,
  onRaiseBudget,
  onShorten,
  onBudgetStays,
}: {
  state: BudgetFitState;
  busy?: boolean;
  onRaiseBudget: () => void;
  onShorten: () => void;
  onBudgetStays: () => void;
}) {
  return (
    <div className="wn-hotel-note mb-6 text-sm text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-3 py-2.5">
      <p className="m-0 font-medium">{budgetFitHeadline(state)}</p>
      <p className="mt-1 mb-3 text-[#92400E]">
        Flights {money(state.breakdown.flights)} for the whole party, stays {money(state.breakdown.stays)},
        daily costs {money(state.breakdown.daily)}. The plan is about {money(state.planTotal)}.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <button
          type="button"
          disabled={busy}
          onClick={onRaiseBudget}
          className="wn-btn min-h-[44px] disabled:opacity-70"
        >
          Raise budget to ~{money(state.raiseTo)}
        </button>
        {state.shortenToNights != null && (
          <button
            type="button"
            disabled={busy}
            onClick={onShorten}
            className="wn-btn min-h-[44px] disabled:opacity-70"
          >
            Shorten to {state.shortenToNights} nights
          </button>
        )}
        {state.flightsLengthNote && (
          <p className="m-0 w-full text-[#92400E]">{state.flightsLengthNote}</p>
        )}
        {state.stayTier !== 'budget' && (
          <button
            type="button"
            disabled={busy}
            onClick={onBudgetStays}
            className="wn-btn min-h-[44px] disabled:opacity-70"
          >
            Switch to budget stays (~{money(state.budgetNightly)}/night)
          </button>
        )}
      </div>
    </div>
  );
}
