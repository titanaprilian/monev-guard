import { renderWithProviders, screen } from '../../utils';
import { describe, expect, it, vi } from 'vitest';
import { RouterPending, RouterError, RouterNotFound } from '@/modules/shell';

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    className,
  }: {
    children: React.ReactNode;
    to: string;
    className?: string;
  }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}));

describe('Router boundary state components', () => {
  it('renders RouterPending with status role', () => {
    renderWithProviders(<RouterPending />);

    const status = screen.getByRole('status');
    expect(status).toBeInTheDocument();
    expect(status).toHaveTextContent(/checking session/i);
    expect(status).toHaveTextContent('Verifying your session');
    expect(status).not.toHaveTextContent(/workspace access/i);
  });

  it('renders RouterError with message, retry action, and Overview link', async () => {
    const reset = vi.fn();
    const { user } = renderWithProviders(
      <RouterError error={new Error('Network timeout')} reset={reset} />
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Network timeout')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /try again/i }));
    expect(reset).toHaveBeenCalledTimes(1);

    expect(
      screen.getByRole('link', { name: /back to overview/i })
    ).toHaveAttribute('href', '/');
  });

  it('renders RouterNotFound with 404 code and link back to Overview', () => {
    renderWithProviders(<RouterNotFound />);

    expect(screen.getByText('404')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /page not found/i })
    ).toBeInTheDocument();
    expect(
      screen.getByText('The requested page does not exist.')
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /back to overview/i })
    ).toHaveAttribute('href', '/');
  });
});
