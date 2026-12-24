import { render, screen } from '@testing-library/react';
import SafeMarkdown from '@/components/SafeMarkdown';

describe('SafeMarkdown', () => {
  it('nests indented bullets under the parent item', () => {
    render(
      <SafeMarkdown
        text={`Things to do
- Water Activities:
  - Snorkeling
  - Diving
- Food`}
      />
    );

    const parent = screen.getByText('Water Activities:').closest('li');
    expect(parent).not.toBeNull();
    const nested = parent?.querySelector('ul');
    expect(nested).not.toBeNull();
    expect(nested?.textContent).toContain('Snorkeling');
    expect(nested?.textContent).toContain('Diving');
    expect(screen.getByText('Food').closest('li')?.querySelector('ul')).toBeNull();
  });
});
