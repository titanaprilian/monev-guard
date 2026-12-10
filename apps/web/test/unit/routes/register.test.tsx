import { renderWithProviders, screen } from '../../utils';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { RegisterPage } from '@/routes/register';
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

describe('RegisterPage route component', () => {
  beforeEach(() => {
    useUIStore.setState({ theme: 'light' });
  });

  it('renders Archival Ledger split layout with Monorepo Starter brand and registration form', () => {
    renderWithProviders(<RegisterPage />);

    expect(screen.getAllByText('Monorepo Starter').length).toBeGreaterThan(0);
    expect(document.querySelectorAll('a[href="#"]').length).toBe(0);

    expect(screen.getByLabelText(/name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
    expect(screen.getByText('At least 8 characters')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /sign in/i })).toHaveAttribute(
      'href',
      '/login'
    );
  });

  it('toggles theme when accessible theme button is clicked', async () => {
    const { user } = renderWithProviders(<RegisterPage />);

    const themeButton = screen.getByRole('button', {
      name: /theme: light\. switch to dark mode/i,
    });
    expect(themeButton).toBeInTheDocument();

    expect(useUIStore.getState().theme).toBe('light');
    await user.click(themeButton);
    expect(useUIStore.getState().theme).toBe('dark');
  });
});
