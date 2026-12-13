import { renderWithProviders, screen } from '../../utils';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ProfilePage } from '@/routes/profile';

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
  createFileRoute: () => (config: unknown) => config,
  useNavigate: () => vi.fn(),
}));

vi.mock('@/modules/auth', () => ({
  useAuth: () => ({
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
    logout: vi.fn(),
    logoutAll: vi.fn(),
  }),
  LogoutButton: () => <button type="button">Logout</button>,
}));

describe('ProfilePage route component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSiapkerjaGet.mockResolvedValue({
      data: { data: { connected: false } },
      error: null,
    });
  });

  it('renders profile details and SiapKerja management inside the route', async () => {
    renderWithProviders(<ProfilePage />);

    const connection = await screen.findByRole('region', {
      name: /siapkerja connection/i,
    });

    expect(
      screen.getByRole('heading', { name: 'Account & Sessions' })
    ).toBeInTheDocument();
    expect(screen.getByText('Test User')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /connect siapkerja/i })
    ).toBeInTheDocument();
    expect(connection).toBeInTheDocument();
  });
});
