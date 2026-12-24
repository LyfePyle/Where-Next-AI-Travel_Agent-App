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

  it('keeps eight cities on one scrolling row with Save trip visible', () => {
    const names = ['Lucerne', 'Interlaken', 'Mürren', 'Zermatt', 'Bern', 'Geneva', 'Lausanne', 'Zurich'];
    render(
      <YourTripBar
        stops={names.map((name, index) => city(`c${index}`, name))}
        onSave={jest.fn()}
        onReorder={jest.fn()}
        isSaving={false}
      />
    );
    const row = document.querySelector('[data-reorder-chips]');
    expect(row).toHaveClass('flex-nowrap');
    expect(row).toHaveClass('overflow-x-auto');
    expect(screen.getAllByRole('button', { name: /Drag to reorder/ })).toHaveLength(8);
    expect(screen.getByRole('button', { name: 'Save trip' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Move Lucerne left' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Zurich right' })).toBeDisabled();
  });
});
