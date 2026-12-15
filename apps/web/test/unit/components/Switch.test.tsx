import { Switch } from '@/components/ui/switch';
import { renderWithProviders, screen } from '../../utils';
import { describe, expect, it, vi } from 'vitest';

describe('Switch component', () => {
  it('toggles when clicked', async () => {
    const onCheckedChange = vi.fn();
    const { user } = renderWithProviders(
      <Switch aria-label="Auto-absen" onCheckedChange={onCheckedChange} />
    );
    const toggle = screen.getByRole('switch', { name: 'Auto-absen' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    await user.click(toggle);
    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });

  it('reports checked state and respects disabled', async () => {
    const onCheckedChange = vi.fn();
    const { user } = renderWithProviders(
      <Switch
        aria-label="Disabled switch"
        checked
        disabled
        onCheckedChange={onCheckedChange}
      />
    );
    const toggle = screen.getByRole('switch', { name: 'Disabled switch' });
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(toggle).toBeDisabled();
    await user.click(toggle);
    expect(onCheckedChange).not.toHaveBeenCalled();
  });
});
