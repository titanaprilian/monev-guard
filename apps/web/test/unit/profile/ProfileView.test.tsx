import { renderWithProviders, screen, waitFor, within } from '../../utils';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ProfileView } from '@/modules/profile';

const mockUseAuth = vi.fn();
const mockLogout = vi.fn().mockResolvedValue(undefined);
const mockNavigate = vi.fn();
const mockSiapkerjaGet = vi.fn();

vi.mock('@/lib/api', () => ({
  api: {
    siapkerja: {
      connection: {
        get: (...args: unknown[]) => mockSiapkerjaGet(...args),
      },
    },
  },
}));

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => mockNavigate,
}));

vi.mock('@/modules/auth', () => ({
  useAuth: () => mockUseAuth(),
  LogoutButton: () => (
    <button type="button" onClick={mockLogout}>
      Logout
    </button>
  ),
}));

describe('ProfileView component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSiapkerjaGet.mockReturnValue(new Promise(() => {}));
    mockUseAuth.mockReturnValue({
      user: {
        id: '1',
        email: 'test@example.com',
        name: 'Test User',
        createdAt: new Date('2025-01-01T12:00:00.000Z'),
      },
      isAuthenticated: true,
      isLoading: false,
      error: null,
      checkAuth: vi.fn(),
      login: vi.fn(),
      register: vi.fn(),
      logout: mockLogout,
      logoutAll: vi.fn().mockResolvedValue(undefined),
    });
  });

  it('offers SiapKerja connection from the account page when disconnected', async () => {
    mockSiapkerjaGet.mockResolvedValue({
      data: { data: { connected: false } },
      error: null,
    });
    renderWithProviders(<ProfileView />);

    const connection = await screen.findByRole('region', {
      name: /siapkerja connection/i,
    });

    expect(
      within(connection).getByLabelText(/siapkerja username or email/i)
    ).toBeInTheDocument();
    expect(
      within(connection).getByLabelText(/siapkerja password/i)
    ).toBeInTheDocument();
    expect(
      within(connection).getByRole('button', { name: /connect siapkerja/i })
    ).toBeInTheDocument();
  });

  it('shows SiapKerja management controls from the account page when connected', async () => {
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
    renderWithProviders(<ProfileView />);

    const connection = await screen.findByRole('region', {
      name: /siapkerja connection/i,
    });

    expect(within(connection).getByText('Connected')).toBeInTheDocument();
    expect(
      within(connection).getByRole('button', { name: /re-verify/i })
    ).toBeInTheDocument();
    expect(
      within(connection).getByRole('button', { name: /update credentials/i })
    ).toBeInTheDocument();
    expect(
      within(connection).getByRole('button', { name: /^disconnect$/i })
    ).toBeInTheDocument();
    expect(
      within(connection).queryByLabelText(/siapkerja password/i)
    ).not.toBeInTheDocument();
  });

  it('renders Account & Sessions header and user basic info without CLI comment copy', () => {
    renderWithProviders(<ProfileView />);

    expect(
      screen.getByRole('heading', { name: 'Account & Sessions' })
    ).toBeInTheDocument();
    expect(screen.queryByText(/\/\//)).not.toBeInTheDocument();
    expect(screen.getByText('Account Details')).toBeInTheDocument();
    expect(screen.getByText('Active Session')).toBeInTheDocument();
    expect(screen.getByText('Test User')).toBeInTheDocument();
    expect(screen.getByText('Name').parentElement).toHaveClass(
      'hover-bg',
      'transition-colors'
    );
    expect(screen.getByText('test@example.com')).toBeInTheDocument();
    expect(screen.getByText(/January 1, 2025/i)).toBeInTheDocument();
  });

  it('renders fallback when name is not provided', () => {
    mockUseAuth.mockReturnValue({
      user: {
        id: '2',
        email: 'noname@example.com',
        createdAt: new Date('2025-02-01T12:00:00.000Z'),
      },
      isAuthenticated: true,
      isLoading: false,
      error: null,
      checkAuth: vi.fn(),
      login: vi.fn(),
      register: vi.fn(),
      logout: mockLogout,
      logoutAll: vi.fn().mockResolvedValue(undefined),
    });

    renderWithProviders(<ProfileView />);
    expect(screen.getByText('noname@example.com')).toBeInTheDocument();
    expect(screen.getByText('N/A')).toBeInTheDocument();
  });

  it('renders standard logout button and calls logout on click', async () => {
    const { user } = renderWithProviders(<ProfileView />);

    const logoutButton = screen.getByRole('button', { name: /^logout$/i });
    expect(logoutButton).toBeInTheDocument();

    await user.click(logoutButton);
    expect(mockLogout).toHaveBeenCalledTimes(1);
  });

  it('opens confirmation dialog on clicking "Revoke all sessions", disables controls while in flight, and navigates on completion', async () => {
    let resolveRevoke!: () => void;
    const logoutAllSpy = vi.fn().mockReturnValue(
      new Promise<void>((resolve) => {
        resolveRevoke = resolve;
      })
    );
    mockUseAuth.mockReturnValue({
      user: {
        id: '1',
        email: 'test@example.com',
        name: 'Test User',
        createdAt: new Date('2025-01-01T12:00:00.000Z'),
      },
      isAuthenticated: true,
      isLoading: false,
      error: null,
      checkAuth: vi.fn(),
      login: vi.fn(),
      register: vi.fn(),
      logout: mockLogout,
      logoutAll: logoutAllSpy,
    });

    const { user } = renderWithProviders(<ProfileView />);

    const triggerButton = screen.getByRole('button', {
      name: /revoke all sessions/i,
    });
    await user.click(triggerButton);

    expect(
      screen.getByRole('heading', { name: /revoke all sessions/i })
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^continue$/i })).toBeNull();

    const confirmButton = screen.getByRole('button', {
      name: /^revoke all sessions$/i,
    });
    await user.click(confirmButton);

    expect(logoutAllSpy).toHaveBeenCalledTimes(1);

    const revokingButton = screen.getByRole('button', { name: /revoking/i });
    expect(revokingButton).toBeDisabled();
    expect(screen.getByRole('button', { name: /cancel/i })).toBeDisabled();

    resolveRevoke();

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith({ to: '/login' });
    });
  });

  it('closes confirmation dialog on Cancel without revoking sessions or navigating', async () => {
    const logoutAllSpy = vi.fn().mockResolvedValue(undefined);
    mockUseAuth.mockReturnValue({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,
      checkAuth: vi.fn(),
      login: vi.fn(),
      register: vi.fn(),
      logout: mockLogout,
      logoutAll: logoutAllSpy,
    });

    const { user } = renderWithProviders(<ProfileView />);
    expect(screen.getAllByText('N/A').length).toBe(3);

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
});
