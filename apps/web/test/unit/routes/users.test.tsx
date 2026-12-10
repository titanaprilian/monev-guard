import { renderWithProviders, screen } from '../../utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Route, UsersPage } from '@/routes/users';

const mockEnsureRole = vi.fn();

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (config: unknown) => config,
  redirect: (opts: { to: string }) => ({ redirectTo: opts.to }),
}));

vi.mock('@/modules/auth', () => ({
  ensureRole: (role: string) => mockEnsureRole(role),
}));

vi.mock('@/modules/users', () => ({
  UsersView: () => <div data-testid="users-view">User Management</div>,
}));

type UsersRouteConfig = {
  beforeLoad: () => Promise<void>;
  component: React.FC;
};

describe('Users route (/users)', () => {
  const routeConfig = Route as unknown as UsersRouteConfig;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('redirects non-admin users to / in beforeLoad', async () => {
    mockEnsureRole.mockResolvedValue(false);

    await expect(routeConfig.beforeLoad()).rejects.toEqual({
      redirectTo: '/',
    });
    expect(mockEnsureRole).toHaveBeenCalledWith('admin');
  });

  it('allows admin users through beforeLoad', async () => {
    mockEnsureRole.mockResolvedValue(true);

    await expect(routeConfig.beforeLoad()).resolves.toBeUndefined();
    expect(mockEnsureRole).toHaveBeenCalledWith('admin');
  });

  it('renders UsersView inside UsersPage', () => {
    renderWithProviders(<UsersPage />);
    expect(screen.getByTestId('users-view')).toBeInTheDocument();
  });
});
