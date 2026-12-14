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

  it('renders Timecard split layout with MonevGuard branding and no dead links', () => {
    renderWithProviders(<LoginPage />);

    const logo = screen.getByRole('img', { name: 'MonevGuard' });
    expect(logo).toHaveTextContent('MonevGuard');
    const logoImage = logo.querySelector('img');
    expect(logoImage).toHaveAttribute('src', '/monev-guard-mobile.png');
    expect(logoImage?.parentElement).toHaveClass(
      'rounded-control',
      'bg-[var(--brand-surface)]',
      'shadow-sheet'
    );
    expect(
      screen.queryByText('// monorepo starter, deep modules pattern')
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText('GitHub')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('LinkedIn')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Instagram')).not.toBeInTheDocument();
    expect(document.querySelectorAll('a[href="#"]').length).toBe(0);

    expect(
      screen.getByText('Attendance & monitoring', { exact: true })
    ).toBeInTheDocument();
    expect(
      screen.getByText('Monitor attendance and manage daily operations.', {
        exact: true,
      })
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'MonevGuard monitors automatic attendance and keeps your Monev history in one place.',
        { exact: true }
      )
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Sign in to MonevGuard' })
    ).toBeInTheDocument();
    expect(
      screen.getByText('Enter your email and password to continue.', {
        exact: true,
      })
    ).toBeInTheDocument();
    expect(screen.getByText('AUTO-ABSEN GUARD')).toBeInTheDocument();
    expect(screen.getByText(/17:00-23:00 WIB/)).toBeInTheDocument();
    expect(screen.getByText('LOG ROTATION QUEUE')).toBeInTheDocument();
    expect(screen.getByText(/FIFO/)).toBeInTheDocument();
    expect(screen.getByText('ATTENDANCE HISTORY')).toBeInTheDocument();
    expect(
      screen.getByText('Automatic attendance, guarded daily.')
    ).toBeInTheDocument();
    const themeButton = screen.getByRole('button', {
      name: /theme: light\. switch to dark mode/i,
    });
    expect(themeButton).toHaveClass('shadow-sheet');
    expect(screen.getByRole('button', { name: 'Sign in' })).toHaveClass(
      'bg-primary',
      'shadow-primary'
    );
    const main = screen.getByRole('main');
    expect(main.querySelector('.sheet.sheet-lift')).not.toBeNull();
    const aside = document.querySelector('aside');
    expect(aside?.querySelector('.sheet.sheet-lift')).not.toBeNull();
    expect(
      screen.queryByText(
        /workspace|shared contracts|ui primitives|modular services|account credentials/i
      )
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^password$/i)).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /create account/i })
    ).not.toBeInTheDocument();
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
    const darkLogo = screen.getByRole('img', { name: 'MonevGuard' });
    expect(darkLogo).toHaveTextContent('MonevGuard');
    const darkLogoImage = darkLogo.querySelector('img');
    expect(darkLogoImage).toHaveAttribute('src', '/monev-guard-mobile.png');
    expect(darkLogoImage?.parentElement).toHaveClass(
      'rounded-control',
      'bg-[var(--brand-surface)]',
      'shadow-sheet'
    );
  });
});
