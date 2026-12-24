'use client';

const STEP = 250;
const MIN = 500;

function clampBudget(value: number, max: number): number {
  if (!Number.isFinite(value)) return MIN;
  return Math.min(max, Math.max(MIN, Math.round(value)));
}

export default function BudgetAmountControl({
  budget,
  suggestedBudget,
  travelers,
  budgetTouched,
  onChange,
  onUseSuggested,
  onLeaveBlank,
}: {
  budget: number | null;
  suggestedBudget: number | null;
  travelers: number;
  budgetTouched: boolean;
  onChange: (value: number) => void;
  onUseSuggested: () => void;
  onLeaveBlank: () => void;
}) {
  const max = Math.max(20000, suggestedBudget ?? 20000, budget ?? 0);
  const shown = budget != null ? budget : budgetTouched ? null : suggestedBudget;
  const differs =
    suggestedBudget != null &&
    budget != null &&
    Math.round(budget) !== Math.round(suggestedBudget);

  const setAmount = (next: number) => {
    onChange(clampBudget(next, max));
  };

  return (
    <div data-budget-control="">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          marginBottom: 12,
        }}
      >
        <span style={{ fontSize: 13, color: 'var(--wn-muted)' }}>
          Total budget (USD) for all travellers
          {!budgetTouched && budget != null ? ' · suggested' : ''}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="Decrease budget"
          className="min-h-[44px] min-w-[44px] rounded-full border border-line bg-white text-xl text-ink"
          disabled={shown == null || shown <= MIN}
          onClick={() => setAmount((shown ?? suggestedBudget ?? MIN) - STEP)}
        >
          −
        </button>
        <label className="flex-1">
          <span className="sr-only">Budget amount</span>
          <input
            type="number"
            inputMode="numeric"
            min={MIN}
            max={max}
            step={STEP}
            value={shown ?? ''}
            placeholder="Optional"
            aria-label="Budget amount"
            onChange={(event) => {
              const raw = event.target.value;
              if (raw === '') return;
              const next = Number(raw);
              if (!Number.isFinite(next)) return;
              setAmount(next);
            }}
            className="wn-input w-full text-center text-xl font-bold"
          />
        </label>
        <button
          type="button"
          aria-label="Increase budget"
          className="min-h-[44px] min-w-[44px] rounded-full border border-line bg-white text-xl text-ink"
          disabled={shown != null && shown >= max}
          onClick={() => setAmount((shown ?? suggestedBudget ?? MIN) + STEP)}
        >
          +
        </button>
      </div>
      {differs && suggestedBudget != null && (
        <p className="mt-2 mb-0 text-sm text-muted">
          Suggested: ${suggestedBudget.toLocaleString()}{' '}
          <button type="button" className="wn-btn-text" onClick={onUseSuggested}>
            Use this
          </button>
        </p>
      )}
      {budget != null && travelers > 0 && (
        <div
          style={{
            marginTop: 8,
            fontSize: 12,
            color: 'var(--wn-muted)',
          }}
        >
          ≈ ${Math.round(budget / travelers).toLocaleString()} per person
          {!budgetTouched ? ' · suggested for this trip length and destination' : ''}
        </div>
      )}
      <button type="button" onClick={onLeaveBlank} className="wn-btn-text mt-2">
        Leave budget blank
      </button>
    </div>
  );
}
