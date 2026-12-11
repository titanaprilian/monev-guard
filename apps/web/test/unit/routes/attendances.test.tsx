import type { ComponentType } from 'react';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Route } from '@/routes/attendances';

const mockEnsureRole = vi.fn();

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (config: unknown) => config,
  redirect: (opts: { to: string }) => ({ redirectTo: opts.to }),
}));

vi.mock('@/modules/auth', () => ({
  ensureRole: (role: string) => mockEnsureRole(role),
}));

vi.mock('@/modules/attendances', () => ({
  AttendanceView: () => <div data-testid="attendance-view" />,
}));

type AttendanceRouteConfig = {
  beforeLoad: () => Promise<void>;
  component: ComponentType;
};

const routeConfig = Route as unknown as AttendanceRouteConfig;

describe('Attendances route (/attendances)', () => {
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

  it('renders the attendance calendar page', () => {
    render(<routeConfig.component />);
    expect(screen.getByTestId('attendance-view')).toBeTruthy();
  });
});
