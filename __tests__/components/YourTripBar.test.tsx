import { render, screen } from '@testing-library/react';
import { YourTripBar } from '@/components/suggestions/SuggestionsDrillDown';
import type { TripStop } from '@/types/trip';

function city(id: string, name: string): TripStop {
  return {
    id,
    city: name,
    country: 'Thailand',
    destination: `${name}, Thailand`,
    startDate: '',
    endDate: '',
    order: 0,
  };
}

describe('YourTripBar', () => {
  it('shows the cities in the routed order', () => {
    render(
      <YourTripBar
        stops={[city('bkk', 'Bangkok'), city('krabi', 'Krabi'), city('lanta', 'Koh Lanta')]}
        onSave={jest.fn()}
        onReorder={jest.fn()}
        isSaving={false}
      />
    );
    const chips = screen.getAllByRole('button', { name: /Drag to reorder/ });
    expect(chips.map((chip) => chip.textContent)).toEqual(['Bangkok', 'Krabi', 'Koh Lanta']);
  });
});
