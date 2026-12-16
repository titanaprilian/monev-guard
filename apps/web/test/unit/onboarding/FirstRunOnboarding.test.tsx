import { useEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders, screen, waitFor } from '../../utils';
import {
  FirstRunOnboarding,
  useIsFirstRunOnboardingActive,
} from '@/modules/onboarding';
import { DashboardView } from '@/modules/dashboard';

const SKIP_KEY = 'monevguard:onboarding-skipped';

const mocks = vi.hoisted(() => ({
  connectionGet: vi.fn(),
  connectionPost: vi.fn(),
  guardGet: vi.fn(),
  logGet: vi.fn(),
  attendanceGet: vi.fn(),
  attendanceTodayGet: vi.fn(),
  toastSuccess: vi.fn(),
  auth: {
    user: {
      id: 'user-1',
      email: 'user@example.com',
      name: 'Regular User',
      role: 'user',
    },
    isAuthenticated: true,
    isRegularUser: true,
    isAdmin: false,
  },
}));

vi.mock('@/lib/api', () => ({
  api: {
    guard: {
      get: (...args: unknown[]) => mocks.guardGet(...args),
      put: vi.fn(),
    },
    attendances: {
      get: (...args: unknown[]) => mocks.attendanceGet(...args),
      today: { get: (...args: unknown[]) => mocks.attendanceTodayGet(...args) },
    },
    'log-rotations': { get: (...args: unknown[]) => mocks.logGet(...args) },
    siapkerja: {
      connection: {
        get: (...args: unknown[]) => mocks.connectionGet(...args),
        post: (...args: unknown[]) => mocks.connectionPost(...args),
        put: vi.fn(),
      },
      verify: { post: vi.fn() },
      delete: vi.fn(),
    },
  },
}));

vi.mock('@/modules/auth', () => ({
  useAuth: () => mocks.auth,
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => mocks.toastSuccess(...args),
    error: vi.fn(),
  },
}));

const CONNECTED = {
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
    companyAddress: 'Jl. Jenderal Sudirman 1, Jakarta',
  },
};

let dashboardMounts = 0;

function DashboardProbe() {
  useEffect(() => {
    dashboardMounts += 1;
  }, []);
  return <div>Dashboard overview</div>;
}

function renderGate() {
  return renderWithProviders(
    <FirstRunOnboarding>
      <DashboardProbe />
    </FirstRunOnboarding>
  );
}

function PhaseProbe() {
  const active = useIsFirstRunOnboardingActive();
  return <div>{active ? 'Phase 1 active' : 'Phase 1 inactive'}</div>;
}

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  localStorage.clear();
  mocks.guardGet.mockResolvedValue({ data: { data: null }, error: null });
  mocks.logGet.mockResolvedValue({ data: { data: [] }, error: null });
  mocks.attendanceGet.mockResolvedValue({ data: { data: [] }, error: null });
  mocks.attendanceTodayGet.mockResolvedValue({
    data: { data: [] },
    error: null,
  });
  dashboardMounts = 0;
  mocks.auth.user = {
    id: 'user-1',
    email: 'user@example.com',
    name: 'Regular User',
    role: 'user',
  };
  mocks.auth.isAuthenticated = true;
  mocks.auth.isRegularUser = true;
  mocks.auth.isAdmin = false;
  mocks.connectionGet.mockResolvedValue({
    data: { data: { connected: false } },
    error: null,
  });
});

describe('FirstRunOnboarding', () => {
  it('shows the onboarding canvas with the 3 steps and embedded form to an unconnected regular user', async () => {
    renderGate();

    expect(
      await screen.findByRole('heading', { name: /monevguard/i })
    ).toBeVisible();
    expect(screen.getByText(/Connect SiapKerja/)).toBeVisible();
    expect(screen.getByText(/≥100 characters per field/)).toBeVisible();
    expect(screen.getByText(/17:00–23:00 WIB/)).toBeVisible();
    expect(screen.getByText(/verified live/i)).toBeVisible();
    expect(screen.getByText(/stored encrypted/i)).toBeVisible();
    expect(
      await screen.findByLabelText(/siapkerja username or email/i)
    ).toBeVisible();
    expect(screen.getByLabelText(/siapkerja password/i)).toBeVisible();
    expect(screen.getByRole('button', { name: /skip for now/i })).toBeVisible();
    expect(screen.queryByText('Dashboard overview')).not.toBeInTheDocument();
    expect(dashboardMounts).toBe(0);
  });

  it('never shows the canvas to a connected regular user', async () => {
    mocks.connectionGet.mockResolvedValue({
      data: { data: CONNECTED },
      error: null,
    });

    renderGate();

    expect(await screen.findByText('Dashboard overview')).toBeVisible();
    expect(
      screen.queryByText(/≥100 characters per field/)
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /skip for now/i })
    ).not.toBeInTheDocument();
  });

  it('never shows the canvas to an admin and does not query the connection', async () => {
    mocks.auth.user = {
      id: 'admin-1',
      email: 'admin@example.com',
      name: 'Admin',
      role: 'admin',
    };
    mocks.auth.isRegularUser = false;
    mocks.auth.isAdmin = true;

    renderGate();

    expect(screen.getByText('Dashboard overview')).toBeVisible();
    expect(mocks.connectionGet).not.toHaveBeenCalled();
    expect(
      screen.queryByRole('button', { name: /skip for now/i })
    ).not.toBeInTheDocument();
  });

  it('shows the dashboard to an unauthenticated visitor without querying the connection', () => {
    mocks.auth.user = null as unknown as typeof mocks.auth.user;
    mocks.auth.isAuthenticated = false;
    mocks.auth.isRegularUser = false;

    renderGate();

    expect(screen.getByText('Dashboard overview')).toBeVisible();
    expect(mocks.connectionGet).not.toHaveBeenCalled();
  });

  it('persists skip in sessionStorage and reveals the dashboard for the rest of the session', async () => {
    const first = renderGate();
    const { user } = first;

    await user.click(
      await screen.findByRole('button', { name: /skip for now/i })
    );

    expect(await screen.findByText('Dashboard overview')).toBeVisible();
    expect(sessionStorage.getItem(SKIP_KEY)).toBe('true');

    first.unmount();
    renderGate();

    expect(screen.getByText('Dashboard overview')).toBeVisible();
    expect(
      screen.queryByRole('button', { name: /skip for now/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/≥100 characters per field/)
    ).not.toBeInTheDocument();
  });

  it('transitions to a freshly mounted dashboard with a confirmation toast on connect', async () => {
    mocks.connectionPost.mockResolvedValue({
      data: { data: CONNECTED },
      error: null,
    });
    const { user } = renderGate();

    await user.type(
      await screen.findByLabelText(/siapkerja username or email/i),
      'ani@example.com'
    );
    await user.type(
      screen.getByLabelText(/siapkerja password/i),
      'rahasiaku-123'
    );
    expect(screen.queryByText('Dashboard overview')).not.toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /connect siapkerja/i })
    );

    expect(await screen.findByText('Dashboard overview')).toBeVisible();
    expect(dashboardMounts).toBe(1);
    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalledTimes(1);
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      expect.stringMatching(/siapkerja connected/i)
    );
    expect(
      screen.queryByRole('button', { name: /skip for now/i })
    ).not.toBeInTheDocument();
  });

  it('keeps the canvas escapable via skip when the connection check fails', async () => {
    mocks.connectionGet.mockResolvedValue({
      data: null,
      error: { value: { error: { message: 'SiapKerja is down' } } },
    });
    const { user } = renderGate();

    expect(
      await screen.findByRole('button', { name: /skip for now/i })
    ).toBeVisible();

    await user.click(screen.getByRole('button', { name: /skip for now/i }));

    expect(await screen.findByText('Dashboard overview')).toBeVisible();
  });

  it('defaults to inactive without a provider', () => {
    renderWithProviders(<PhaseProbe />);

    expect(screen.getByText('Phase 1 inactive')).toBeVisible();
  });

  it('reports inactive to children rendered normally for a connected user', async () => {
    mocks.connectionGet.mockResolvedValue({
      data: { data: CONNECTED },
      error: null,
    });

    renderWithProviders(
      <FirstRunOnboarding>
        <PhaseProbe />
      </FirstRunOnboarding>
    );

    expect(await screen.findByText('Phase 1 inactive')).toBeVisible();
  });

  it('reports inactive after skip and does not mount gated children while active', async () => {
    const { user } = renderWithProviders(
      <FirstRunOnboarding>
        <PhaseProbe />
      </FirstRunOnboarding>
    );

    expect(
      await screen.findByRole('button', { name: /skip for now/i })
    ).toBeVisible();
    expect(screen.queryByText('Phase 1 inactive')).not.toBeInTheDocument();
    expect(screen.queryByText('Phase 1 active')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /skip for now/i }));

    expect(await screen.findByText('Phase 1 inactive')).toBeVisible();
  });

  it('gates the composed dashboard while Phase 1 is active with no How it works button', async () => {
    renderWithProviders(
      <FirstRunOnboarding>
        <DashboardView />
      </FirstRunOnboarding>
    );

    expect(
      await screen.findByRole('button', { name: /skip for now/i })
    ).toBeVisible();
    expect(
      screen.queryByRole('heading', { name: /attendance timecard/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /how it works/i })
    ).not.toBeInTheDocument();
  });
});
