import { renderWithProviders, screen } from '../../utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LogRotationsPage, Route } from '@/routes/log-rotations';

const mockEnsureRole = vi.fn();

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (config: unknown) => config,
  redirect: (opts: { to: string }) => ({ redirectTo: opts.to }),
}));

vi.mock('@/modules/auth', () => ({
  ensureRole: (role: string) => mockEnsureRole(role),
}));

vi.mock('@/modules/log-rotation', () => ({
  LogRotationView: () => <div data-testid="log-rotation-view" />,
}));

type RouteConfig = { beforeLoad: () => Promise<void> };

describe('Log rotations route (/log-rotations)', () => {
  const routeConfig = Route as unknown as RouteConfig;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('redirects non-users (admins) to / in beforeLoad', async () => {
    mockEnsureRole.mockResolvedValue(false);
    await expect(routeConfig.beforeLoad()).rejects.toEqual({ redirectTo: '/' });
    expect(mockEnsureRole).toHaveBeenCalledWith('user');
  });

  it('allows regular users through', async () => {
    mockEnsureRole.mockResolvedValue(true);
    await expect(routeConfig.beforeLoad()).resolves.toBeUndefined();
  });

  it('renders LogRotationView', () => {
    renderWithProviders(<LogRotationsPage />);
    expect(screen.getByTestId('log-rotation-view')).toBeInTheDocument();
  });
});
