import { render, screen } from '@testing-library/react';
import TripBudgetTab from '@/components/trip-hub/TripBudgetTab';
import type { TripStop } from '@/types/trip';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: jest.fn(), push: jest.fn() }),
}));

const stops: TripStop[] = [
  {
    id: '1',
    destination: 'Lucerne, Switzerland',
    city: 'Lucerne',
    country: 'Switzerland',
    startDate: '2027-06-10',
    endDate: '2027-06-14',
    nights: 4,
  },
];

describe('TripBudgetTab leftover', () => {
  it('shows the realistic plan cost and leftover when the budget is far above it', () => {
    render(
      <TripBudgetTab
        tripId="trip-1"
        budgetAmount={14250}
        hotelEstimate={1650}
        flightEstimate={2500}
        dailyEstimate={2090}
        startDate="2027-06-10"
        stops={stops}
        adults={2}
      />
    );
    expect(screen.getByText(/Plan estimate/)).toHaveTextContent('$6,240');
    expect(screen.getByText(/left over after this plan/)).toHaveTextContent('$8,010');
    expect(screen.getByText('$14,250.00')).toBeInTheDocument();
  });
});
