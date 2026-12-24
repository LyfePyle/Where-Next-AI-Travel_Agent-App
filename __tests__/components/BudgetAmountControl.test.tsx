import { fireEvent, render, screen } from '@testing-library/react';
import BudgetAmountControl from '@/components/plan-trip/BudgetAmountControl';

describe('BudgetAmountControl', () => {
  it('shows the suggestion and lets Use this restore it', () => {
    const onUseSuggested = jest.fn();
    render(
      <BudgetAmountControl
        budget={14250}
        suggestedBudget={6250}
        travelers={2}
        budgetTouched
        onChange={jest.fn()}
        onUseSuggested={onUseSuggested}
        onLeaveBlank={jest.fn()}
      />
    );
    expect(screen.getByText(/Suggested: \$6,250/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Use this' }));
    expect(onUseSuggested).toHaveBeenCalled();
  });

  it('changes the budget with the plus and minus buttons', () => {
    const onChange = jest.fn();
    render(
      <BudgetAmountControl
        budget={6250}
        suggestedBudget={6250}
        travelers={2}
        budgetTouched={false}
        onChange={onChange}
        onUseSuggested={jest.fn()}
        onLeaveBlank={jest.fn()}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Increase budget' }));
    expect(onChange).toHaveBeenCalledWith(6500);
    fireEvent.click(screen.getByRole('button', { name: 'Decrease budget' }));
    expect(onChange).toHaveBeenCalledWith(6000);
  });
});
