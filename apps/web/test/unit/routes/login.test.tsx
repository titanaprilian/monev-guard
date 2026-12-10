import { renderWithProviders, screen } from '../../utils';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { LoginPage } from '@/routes/login';
import { useUIStore } from '@/store/uiStore';

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (config: unknown) => config,
  Link: ({
    children,
    to,
    className,
    ...props
  }: {
    children: React.ReactNode;
    to: string;
    className?: string;
    [key: string]: unknown;
  }) => (
    <a href={to} className={className} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}));

describe('LoginPage route component', () => {
  beforeEach(() => {
    useUIStore.setState({ theme: 'light' });
  });

  it('renders Archival Ledger split layout with Monorepo Starter brand and no dead links', () => {
    renderWithProviders(<LoginPage />);

    expect(screen.getAllByText('Monorepo Starter').length).toBeGreaterThan(0);
    expect(
      screen.queryByText('// monorepo starter, deep modules pattern')
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText('GitHub')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('LinkedIn')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Instagram')).not.toBeInTheDocument();
    expect(document.querySelectorAll('a[href="#"]').length).toBe(0);

    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /create account/i })
    ).toHaveAttribute('href', '/register');
  });

  it('toggles theme when accessible theme button is clicked', async () => {
    const { user } = renderWithProviders(<LoginPage />);

    const themeButton = screen.getByRole('button', {
      name: /theme: light\. switch to dark mode/i,
    });
    expect(themeButton).toBeInTheDocument();

    expect(useUIStore.getState().theme).toBe('light');
    await user.click(themeButton);
    expect(useUIStore.getState().theme).toBe('dark');
  });
});
