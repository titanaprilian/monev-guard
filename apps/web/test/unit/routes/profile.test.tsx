import { renderWithProviders, screen } from '../../utils';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ProfilePage } from '@/routes/profile';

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
  });

  it('renders the ProfileView component inside route', () => {
    renderWithProviders(<ProfilePage />);

    expect(
      screen.getByRole('heading', { name: 'Account & Sessions' })
    ).toBeInTheDocument();
    expect(screen.getByText('Test User')).toBeInTheDocument();
  });
});
