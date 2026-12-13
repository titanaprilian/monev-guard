import type { ReactNode } from 'react';
import { renderWithProviders, screen, waitFor, within } from '../../utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DashboardView } from '@/modules/dashboard';

const mocks = vi.hoisted(() => ({
  guardGet: vi.fn(),
  todayGet: vi.fn(),
  attendanceGet: vi.fn(),

  auth: {
    user: {
      id: 'user-1',
      email: 'user@example.com',
      name: 'Regular User',
      role: 'user',
    },
    isAuthenticated: true,
    isRegularUser: true,
  },
}));

vi.mock('@/lib/api', () => ({
  api: {
    guard: { get: mocks.guardGet },
    attendances: {
      today: { get: mocks.todayGet },
      get: mocks.attendanceGet,
    },
  },
}));

vi.mock('@/modules/auth', () => ({
  useAuth: () => mocks.auth,
}));

vi.mock('@tanstack/react-router', () => ({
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

const GUARD_CONFIG = {
  autoAbsen: true,
  clockInTime: '17:00',
  offDays: ['saturday', 'sunday'],
  skipNationalHolidays: true,
  location: 'Office Jakarta',
  latitude: -6.2,
  longitude: 106.8,
  siapkerjaConnected: true,
  locationFromProfile: false,
};

function response<T>(data: T) {
  return { data: { data }, error: null };
}

beforeEach(() => {
  vi.clearAllMocks();

  mocks.guardGet.mockResolvedValue(response(GUARD_CONFIG));
  mocks.todayGet.mockResolvedValue(
    response({
      status: 'already_absent',
      date: '2026-12-13',
      attendance: {
        id: 'attendance-1',
        date: '2026-12-13',
        status: 'PRESENT',
        createdAt: '2026-12-13T01:00:00.000Z',
        approvalStatus: 'SUBMITTED',
        reviewedAt: null,
        leaveReason: null,
        latitude: -6.2,
        longitude: 106.8,
        checkInTime: '08:02:15',
        checkOutTime: null,
        notes: null,
        dailyLog: null,
      },
      dailyLog: null,
    })
  );
  mocks.attendanceGet.mockResolvedValue(response([]));
});

describe('DashboardView (attendance guard overview)', () => {
  it('shows guard status, schedule, today’s attendance, and a route to settings', async () => {
    renderWithProviders(<DashboardView />);

    expect(
      await screen.findByRole('heading', { level: 1, name: /overview/i })
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/automatic attendance is enabled/i)
    ).toBeVisible();
    expect(screen.getByText('Armed')).toBeVisible();
    expect(screen.getByText(/17:00 WIB/)).toBeVisible();
    expect(screen.getByText(/Monday through Friday/i)).toBeVisible();
    expect(screen.getByText(/national holidays/i)).toBeVisible();
    expect(await screen.findByText('Attendance recorded')).toBeVisible();
    const todaySection = screen.getByRole('region', {
      name: /today’s attendance/i,
    });
    expect(within(todaySection).getByText('Present')).toBeVisible();
    expect(
      screen.getByRole('link', { name: /guard settings/i })
    ).toHaveAttribute('href', '/guard');
  });

  it.each([
    {
      label: 'a paused guard with no scheduled workdays',
      config: {
        ...GUARD_CONFIG,
        autoAbsen: false,
        offDays: [
          'monday',
          'tuesday',
          'wednesday',
          'thursday',
          'friday',
          'saturday',
          'sunday',
        ],
      },
      status: 'Automatic attendance is paused.',
      badge: 'Paused',
      schedule: 'No scheduled workdays',
    },
    {
      label: 'a disconnected account with custom working days',
      config: {
        ...GUARD_CONFIG,
        siapkerjaConnected: false,
        offDays: ['wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
      },
      status: 'Connect your SiapKerja account to enable automatic attendance.',
      badge: 'Setup incomplete',
      schedule: 'Monday, Tuesday',
    },
    {
      label: 'a guard that needs location settings',
      config: {
        ...GUARD_CONFIG,
        location: null,
        latitude: null,
        longitude: null,
      },
      status: 'Add a check-in location and coordinates to finish guard setup.',
      badge: 'Setup incomplete',
      schedule: 'Monday through Friday',
    },
  ])('explains $label', async ({ config, status, badge, schedule }) => {
    mocks.guardGet.mockResolvedValue(response(config));
    renderWithProviders(<DashboardView />);

    expect(await screen.findByText(status)).toBeVisible();
    expect(screen.getByText(badge)).toBeVisible();
    expect(screen.getByText(schedule)).toBeVisible();
    if (!config.siapkerjaConnected) {
      expect(
        screen.getByRole('link', {
          name: /connect siapkerja in account settings/i,
        })
      ).toHaveAttribute('href', '/profile');
    } else {
      expect(
        screen.queryByRole('link', {
          name: /connect siapkerja in account settings/i,
        })
      ).not.toBeInTheDocument();
    }
  });

  it('retries loading guard settings after an error', async () => {
    mocks.guardGet
      .mockRejectedValueOnce(new Error('Guard settings are unavailable.'))
      .mockResolvedValueOnce(response(GUARD_CONFIG));
    const { user } = renderWithProviders(<DashboardView />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Guard settings are unavailable.'
    );
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(
      await screen.findByText(/Automatic attendance is enabled/i)
    ).toBeVisible();
  });

  it('shows read-only attendance history and can page to older records', async () => {
    mocks.attendanceGet
      .mockResolvedValueOnce(
        response([
          {
            id: 'attendance-current',
            date: '2026-12-12',
            status: 'PRESENT',
            createdAt: '2026-12-12T01:00:00.000Z',
            approvalStatus: 'SUBMITTED',
            reviewedAt: null,
            leaveReason: null,
            latitude: -6.2,
            longitude: 106.8,
            checkInTime: '08:00:00',
            checkOutTime: null,
            notes: null,
            dailyLog: null,
          },
        ])
      )
      .mockResolvedValueOnce(
        response([
          {
            id: 'attendance-older',
            date: '2026-11-30',
            status: 'PRESENT',
            createdAt: '2026-11-30T01:00:00.000Z',
            approvalStatus: 'APPROVED',
            reviewedAt: null,
            leaveReason: null,
            latitude: -6.2,
            longitude: 106.8,
            checkInTime: '08:04:00',
            checkOutTime: null,
            notes: null,
            dailyLog: null,
          },
        ])
      );
    const { user } = renderWithProviders(<DashboardView />);

    await user.click(
      await screen.findByRole('button', {
        name: /December 12, 2026, PRESENT/i,
      })
    );
    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByRole('heading', { name: /attendance for/i })
    ).toBeVisible();
    expect(within(dialog).getByText('Present')).toBeVisible();
    expect(
      within(dialog).queryByRole('button', {
        name: /submit clock-in|edit|delete/i,
      })
    ).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: /previous month/i }));

    expect(
      await screen.findByRole('button', {
        name: /November 30, 2026, PRESENT/i,
      })
    ).toBeVisible();
    await waitFor(() => expect(mocks.attendanceGet).toHaveBeenCalledTimes(2));
    expect(mocks.attendanceGet).toHaveBeenLastCalledWith({
      $query: { startDate: '2026-11-01', endDate: '2026-11-30' },
    });
  });

  it('does not expose diagnostics, system settings, or manual report actions', async () => {
    renderWithProviders(<DashboardView />);

    await screen.findByText('Attendance recorded');
    const todaySection = screen.getByRole('region', {
      name: /today’s attendance/i,
    });
    expect(within(todaySection).getByText('Present')).toBeVisible();

    expect(screen.queryByText(/live readiness/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: /system settings/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/JWT \+ httpOnly Cookie/i)
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /fill the report today/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /calendar & history/i })
    ).not.toBeInTheDocument();
  });
});
