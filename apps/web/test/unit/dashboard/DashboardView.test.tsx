import type { ReactNode } from 'react';
import { renderWithProviders, screen, waitFor, within } from '../../utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DashboardView } from '@/modules/dashboard';

const mockHealthGet = vi.fn();
const mockSiapkerjaGet = vi.fn();
const mockSiapkerjaPost = vi.fn();
const mockUseAuth = vi.fn();
const mockNavigate = vi.fn();

vi.mock('@/lib/api', () => ({
  api: {
    health: {
      get: (...args: unknown[]) => mockHealthGet(...args),
    },
    siapkerja: {
      connection: {
        get: (...args: unknown[]) => mockSiapkerjaGet(...args),
        post: (...args: unknown[]) => mockSiapkerjaPost(...args),
      },
    },
  },
}));

vi.mock('@/modules/auth', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => mockNavigate,
  Link: ({
    to,
    children,
    className,
  }: {
    to: string;
    children: ReactNode;
    className?: string;
  }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}));

function createAuthMock(overrides: Record<string, unknown> = {}) {
  return {
    user: {
      id: 'user-1',
      email: 'admin@example.com',
      name: 'Admin User',
      createdAt: new Date('2025-01-01T00:00:00.000Z'),
    },
    isAuthenticated: true,
    isRegularUser: false,
    isLoading: false,
    error: null,
    checkAuth: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    logoutAll: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe('DashboardView (System Overview)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue(createAuthMock());
    mockHealthGet.mockResolvedValue({
      data: { status: 'ok', db: true },
      error: null,
    });
    mockSiapkerjaGet.mockReturnValue(new Promise(() => {}));
  });

  it('links regular users to the clock-in page', async () => {
    mockUseAuth.mockReturnValue(createAuthMock({ isRegularUser: true }));
    renderWithProviders(<DashboardView />);

    const action = await screen.findByRole('link', {
      name: /fill the report today/i,
    });
    expect(action).toHaveAttribute('href', '/clock-in');
  });

  it('does not show the clock-in action to admins', async () => {
    renderWithProviders(<DashboardView />);
    await screen.findByText('Operational');

    expect(
      screen.queryByRole('link', { name: /fill the report today/i })
    ).not.toBeInTheDocument();
  });

  it('renders loading skeleton state while initial health probe is in flight', () => {
    mockHealthGet.mockReturnValue(new Promise(() => {}));

    renderWithProviders(<DashboardView />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'System Overview' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /refresh health/i })
    ).toBeDisabled();
    expect(screen.getAllByTestId('readiness-skeleton').length).toBeGreaterThan(
      0
    );
  });

  it('uses understandable labels for failed technical health checks', async () => {
    mockHealthGet.mockRejectedValueOnce(new Error('Network timeout'));
    renderWithProviders(<DashboardView />);

    const readiness = await screen.findByRole('region', {
      name: /live readiness/i,
    });
    expect(within(readiness).getByText('Unreachable')).toBeVisible();
    expect(within(readiness).getByText('Unavailable')).toBeVisible();
    expect(
      within(readiness).getByText(/health probe failed: network timeout/i)
    ).toBeVisible();
  });

  it('renders healthy readiness strip, system settings ledger, and current session without fake chrome', async () => {
    renderWithProviders(<DashboardView />);

    expect(await screen.findByText('Operational')).toBeInTheDocument();
    expect(screen.queryByText(/starter/i)).not.toBeInTheDocument();
    expect(screen.getByText(/system configuration/)).toBeInTheDocument();
    expect(screen.getByText('runtime settings')).toBeInTheDocument();
    expect(screen.getByText('Connected')).toBeInTheDocument();
    expect(screen.getByText('JWT + httpOnly Cookie')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText(/\d+\s*ms/)).toBeInTheDocument();

    // System Settings Ledger
    expect(
      screen.getByRole('heading', { level: 2, name: 'System Settings' })
    ).toBeInTheDocument();
    expect(screen.getByText('environment')).toBeInTheDocument();
    expect(screen.getByText('version')).toBeInTheDocument();
    expect(screen.getByText('auth.access_ttl')).toBeInTheDocument();
    expect(screen.getByText('auth.refresh_mode')).toBeInTheDocument();

    expect(screen.getByText('admin@example.com')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /revoke all sessions/i })
    ).toBeInTheDocument();

    // Zero fake chrome
    expect(screen.queryByText('Metric one')).not.toBeInTheDocument();
    expect(screen.queryByText('Jane Cooper')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '+ Add new' })
    ).not.toBeInTheDocument();
  });

  it('invokes GET /health on Refresh Health click and updates live status', async () => {
    const { user } = renderWithProviders(<DashboardView />);

    expect(await screen.findByText('Operational')).toBeInTheDocument();
    expect(mockHealthGet).toHaveBeenCalledTimes(1);

    mockHealthGet.mockResolvedValueOnce({
      data: { status: 'ok', db: false },
      error: null,
    });

    await user.click(screen.getByRole('button', { name: /refresh health/i }));

    await waitFor(() => {
      expect(mockHealthGet).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByText('Disconnected')).toBeInTheDocument();
  });

  it('displays recoverable error state when health probe fails and recovers on retry', async () => {
    mockHealthGet.mockRejectedValueOnce(new Error('Network timeout'));

    const { user } = renderWithProviders(<DashboardView />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Network timeout'
    );
    expect(screen.getByText('Unreachable')).toBeInTheDocument();
    expect(screen.getByText('Unavailable')).toBeInTheDocument();

    mockHealthGet.mockResolvedValueOnce({
      data: { status: 'ok', db: true },
      error: null,
    });

    await user.click(screen.getByRole('button', { name: /refresh health/i }));

    expect(await screen.findByText('Operational')).toBeInTheDocument();
    expect(screen.getByText('Connected')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('opens confirmation dialog for Revoke all sessions and calls logoutAll on confirm', async () => {
    const logoutAllSpy = vi.fn().mockResolvedValue(undefined);
    mockUseAuth.mockReturnValue(createAuthMock({ logoutAll: logoutAllSpy }));

    const { user } = renderWithProviders(<DashboardView />);
    await screen.findByText('Operational');

    await user.click(
      screen.getByRole('button', { name: /revoke all sessions/i })
    );

    expect(
      screen.getByRole('heading', { name: /revoke all sessions/i })
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /confirm revoke/i }));

    await waitFor(() => {
      expect(logoutAllSpy).toHaveBeenCalledTimes(1);
    });
    expect(mockNavigate).toHaveBeenCalledWith({ to: '/login' });
  });

  it('closes Revoke all sessions dialog on Cancel without calling logoutAll', async () => {
    const logoutAllSpy = vi.fn().mockResolvedValue(undefined);
    mockUseAuth.mockReturnValue(createAuthMock({ logoutAll: logoutAllSpy }));

    const { user } = renderWithProviders(<DashboardView />);
    await screen.findByText('Operational');

    await user.click(
      screen.getByRole('button', { name: /revoke all sessions/i })
    );
    expect(
      screen.getByRole('heading', { name: /revoke all sessions/i })
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /cancel/i }));

    await waitFor(() => {
      expect(
        screen.queryByRole('heading', { name: /revoke all sessions/i })
      ).not.toBeInTheDocument();
    });
    expect(logoutAllSpy).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('renders Degraded, Inactive, and error states for non-ok health responses and unauthenticated session', async () => {
    mockUseAuth.mockReturnValue(
      createAuthMock({ user: null, isAuthenticated: false })
    );
    mockHealthGet.mockResolvedValueOnce({
      data: { status: 'degraded', db: false },
      error: null,
    });

    const { user } = renderWithProviders(<DashboardView />);

    expect(await screen.findByText('Degraded')).toBeInTheDocument();
    expect(screen.getByText('Disconnected')).toBeInTheDocument();
    expect(screen.getByText('Inactive')).toBeInTheDocument();
    expect(screen.getByText('N/A')).toBeInTheDocument();
    expect(screen.getByText('Disabled')).toBeInTheDocument();

    mockHealthGet.mockResolvedValueOnce({
      data: null,
      error: { status: 503, value: 'Service Unavailable' },
    });

    await user.click(screen.getByRole('button', { name: /refresh health/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'API health check failed'
    );

    mockHealthGet.mockRejectedValueOnce('non-error rejection');
    await user.click(screen.getByRole('button', { name: /refresh health/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to reach API'
    );
  });

  it('links disconnected users from the Overview status to account management', async () => {
    mockSiapkerjaGet.mockResolvedValue({
      data: { data: { connected: false } },
      error: null,
    });
    renderWithProviders(<DashboardView />);

    const status = await screen.findByRole('region', {
      name: /siapkerja account status/i,
    });
    expect(within(status).getByText('Not connected')).toBeInTheDocument();
    expect(
      within(status).getByRole('link', { name: /connect account/i })
    ).toHaveAttribute('href', '/profile');
    expect(
      within(status).queryByLabelText(/siapkerja username or email/i)
    ).not.toBeInTheDocument();
    expect(
      within(status).queryByLabelText(/siapkerja password/i)
    ).not.toBeInTheDocument();
    expect(
      within(status).queryByRole('button', { name: /re-verify|disconnect/i })
    ).not.toBeInTheDocument();
  });

  it('shows connected status and links to account management without duplicating controls', async () => {
    mockSiapkerjaGet.mockResolvedValue({
      data: {
        data: {
          connected: true,
          siapkerjaUsername: 'ani@example.com',
          lastVerifiedAt: '2026-12-11T02:00:00.000Z',
          profile: {
            fullname: 'Ani Lestari',
            mitra: 'PT Maju',
            position: 'Frontend Developer',
            participantId: 'participant-42',
            startDate: '2026-01-05',
            endDate: '2026-06-05',
            companyAddress: 'Jl. Sudirman 1',
          },
        },
      },
      error: null,
    });

    renderWithProviders(<DashboardView />);

    const status = await screen.findByRole('region', {
      name: /siapkerja account status/i,
    });
    expect(within(status).getByText('Connected')).toBeInTheDocument();
    expect(
      within(status).getByRole('link', { name: /manage account/i })
    ).toHaveAttribute('href', '/profile');
    expect(
      within(status).queryByText('ani@example.com')
    ).not.toBeInTheDocument();
    expect(within(status).queryByText('Ani Lestari')).not.toBeInTheDocument();
    expect(
      within(status).queryByRole('button', {
        name: /re-verify|update credentials|disconnect/i,
      })
    ).not.toBeInTheDocument();
  });

  it('hides the SiapKerja card and skips its request when unauthenticated', async () => {
    mockUseAuth.mockReturnValue(
      createAuthMock({ user: null, isAuthenticated: false })
    );

    renderWithProviders(<DashboardView />);

    await screen.findByText('Operational');
    expect(
      screen.queryByRole('heading', { name: /siapkerja account/i })
    ).not.toBeInTheDocument();
    expect(mockSiapkerjaGet).not.toHaveBeenCalled();
  });
});
