import type { ReactNode } from 'react';
import { renderWithProviders, screen } from '../../utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Route } from '@/routes/index';

const mockHealthGet = vi.fn();

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (config: unknown) => config,
  useNavigate: () => vi.fn(),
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

vi.mock('@/lib/api', () => ({
  api: {
    health: {
      get: (...args: unknown[]) => mockHealthGet(...args),
    },
  },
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
}));

describe('Index route component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHealthGet.mockResolvedValue({
      data: { status: 'ok', db: true },
      error: null,
    });
  });

  it('renders DashboardView inside the index route', async () => {
    const IndexComponent = (Route as unknown as { component: React.FC })
      .component;
    renderWithProviders(<IndexComponent />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'System Overview' })
    ).toBeInTheDocument();
    expect(await screen.findByText('Operational')).toBeInTheDocument();
  });
});
