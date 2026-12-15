import { Textarea } from '@/components/ui/textarea';
import { renderWithProviders, screen } from '../../utils';
import { describe, expect, it } from 'vitest';

describe('Textarea component', () => {
  it('renders and accepts typed input', async () => {
    const { user } = renderWithProviders(
      <Textarea aria-label="Notes" placeholder="Write here" rows={3} />
    );
    const textarea = screen.getByRole('textbox', { name: 'Notes' });
    expect(textarea).toHaveAttribute('rows', '3');
    await user.type(textarea, 'logbook entry');
    expect(textarea).toHaveValue('logbook entry');
  });

  it('applies design token classes and disabled state', () => {
    renderWithProviders(<Textarea aria-label="Disabled notes" disabled />);
    const textarea = screen.getByRole('textbox', { name: 'Disabled notes' });
    expect(textarea).toHaveClass('border-c', 'bg-card', 'rounded-control');
    expect(textarea).toHaveClass('focus-visible:ring-2');
    expect(textarea).toBeDisabled();
  });
});
