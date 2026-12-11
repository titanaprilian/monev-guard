import type { ComponentType } from 'react';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Route } from '@/routes/clock-in';

const mockEnsureRole = vi.fn();

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (config: unknown) => config,
  redirect: (options: { to: string }) => ({ redirectTo: options.to }),
}));

vi.mock('@/modules/auth', () => ({
  ensureRole: (role: string) => mockEnsureRole(role),
}));

vi.mock('@/modules/clock-in', () => ({
  ClockInView: () => <div data-testid="clock-in-view" />,
}));

type ClockInRouteConfig = {
  beforeLoad: () => Promise<void>;
  component: ComponentType;
};

const routeConfig = Route as unknown as ClockInRouteConfig;

describe('Clock-in route (/clock-in)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('redirects non-users to the dashboard', async () => {
    mockEnsureRole.mockResolvedValue(false);

    await expect(routeConfig.beforeLoad()).rejects.toEqual({
      redirectTo: '/',
    });
    expect(mockEnsureRole).toHaveBeenCalledWith('user');
  });

  it('allows user accounts through the route guard', async () => {
    mockEnsureRole.mockResolvedValue(true);

    await expect(routeConfig.beforeLoad()).resolves.toBeUndefined();
    expect(mockEnsureRole).toHaveBeenCalledWith('user');
  });

  it('renders the clock-in page module', () => {
    render(<routeConfig.component />);
    expect(screen.getByTestId('clock-in-view')).toBeTruthy();
  });
});
