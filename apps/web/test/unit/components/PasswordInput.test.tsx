import { PasswordInput } from '@/components/ui/password-input';
import { renderWithProviders, screen } from '../../utils';
import { describe, expect, it, vi } from 'vitest';

describe('PasswordInput component', () => {
  it('renders masked password input by default with accessible toggle button', () => {
    renderWithProviders(<PasswordInput placeholder="Enter password" />);

    const input = screen.getByPlaceholderText('Enter password');
    const toggle = screen.getByRole('button', { name: 'Show password' });

    expect(input).toHaveAttribute('type', 'password');
    expect(toggle).toHaveAttribute('type', 'button');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(toggle).toHaveClass('h-11', 'w-11', 'sm:h-9', 'sm:w-9');
  });

  it('toggles input visibility and accessibility attributes on click', async () => {
    const { user } = renderWithProviders(
      <PasswordInput placeholder="Enter password" />
    );

    const input = screen.getByPlaceholderText('Enter password');
    const showButton = screen.getByRole('button', { name: 'Show password' });

    await user.click(showButton);

    expect(input).toHaveAttribute('type', 'text');
    const hideButton = screen.getByRole('button', { name: 'Hide password' });
    expect(hideButton).toHaveAttribute('aria-pressed', 'true');

    await user.click(hideButton);

    expect(input).toHaveAttribute('type', 'password');
    expect(
      screen.getByRole('button', { name: 'Show password' })
    ).toHaveAttribute('aria-pressed', 'false');
  });

  it('does not trigger form submission when toggle button is clicked', async () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    const { user } = renderWithProviders(
      <form onSubmit={onSubmit}>
        <PasswordInput placeholder="Enter password" />
        <button type="submit">Submit</button>
      </form>
    );

    await user.click(screen.getByRole('button', { name: 'Show password' }));

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('disables toggle button when input is disabled', () => {
    renderWithProviders(
      <PasswordInput placeholder="Enter password" disabled />
    );

    expect(screen.getByPlaceholderText('Enter password')).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Show password' })
    ).toBeDisabled();
  });
});
