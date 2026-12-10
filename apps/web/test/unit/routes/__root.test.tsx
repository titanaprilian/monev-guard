import type { ReactNode } from 'react';
import { renderWithProviders, screen } from '../../utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Route } from '@/routes/__root';

const mockEnsureAuth = vi.fn();
const mockUseAuth = vi.fn();

vi.mock('@tanstack/react-router', () => ({
  createRootRoute: (config: unknown) => config,
  Outlet: () => <div data-testid="route-outlet">Outlet Content</div>,
  redirect: (opts: { to: string }) => ({ redirectTo: opts.to }),
}));

vi.mock('@/modules/auth', () => ({
  ensureAuth: () => mockEnsureAuth(),
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/modules/shell', () => ({
  Shell: ({ children }: { children: ReactNode }) => (
    <div data-testid="app-shell">{children}</div>
  ),
}));

vi.mock('@/components/ui/sonner', () => ({
  Toaster: () => <div data-testid="toaster" />,
}));

type RootRouteConfig = {
  beforeLoad: (ctx: { location: { pathname: string } }) => Promise<void>;
  component: React.FC;
};

describe('Root route', () => {
  const rootConfig = Route as unknown as RootRouteConfig;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('redirects unauthenticated users on protected routes to /login', async () => {
    mockEnsureAuth.mockResolvedValue(false);

    await expect(
      rootConfig.beforeLoad({ location: { pathname: '/' } })
    ).rejects.toEqual({ redirectTo: '/login' });
  });

  it('redirects authenticated users on /login to / and treats /register as protected', async () => {
    mockEnsureAuth.mockResolvedValue(true);

    await expect(
      rootConfig.beforeLoad({ location: { pathname: '/login' } })
    ).rejects.toEqual({ redirectTo: '/' });

    mockEnsureAuth.mockResolvedValue(false);

    await expect(
      rootConfig.beforeLoad({ location: { pathname: '/register' } })
    ).rejects.toEqual({ redirectTo: '/login' });
  });

  it('allows authenticated users on protected routes and unauthenticated users on public routes', async () => {
    mockEnsureAuth.mockResolvedValue(true);
    await expect(
      rootConfig.beforeLoad({ location: { pathname: '/' } })
    ).resolves.toBeUndefined();

    mockEnsureAuth.mockResolvedValue(false);
    await expect(
      rootConfig.beforeLoad({ location: { pathname: '/login' } })
    ).resolves.toBeUndefined();
  });

  it('renders Shell around Outlet when authenticated and bare Outlet when unauthenticated', () => {
    mockUseAuth.mockReturnValue({ isAuthenticated: true });
    const RootComponent = rootConfig.component;
    const { rerender } = renderWithProviders(<RootComponent />);

    expect(screen.getByTestId('app-shell')).toBeInTheDocument();
    expect(screen.getByTestId('route-outlet')).toBeInTheDocument();
    expect(screen.getByTestId('toaster')).toBeInTheDocument();

    mockUseAuth.mockReturnValue({ isAuthenticated: false });
    rerender(<RootComponent />);

    expect(screen.queryByTestId('app-shell')).not.toBeInTheDocument();
    expect(screen.getByTestId('route-outlet')).toBeInTheDocument();
  });
});
