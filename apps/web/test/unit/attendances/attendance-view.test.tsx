import { createElement, type ReactNode } from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  MagangHubAttendance,
  MagangHubDailyLog,
  TodayAttendanceStatus,
} from '@repo/contracts';
import { AttendanceView, TodayAttendanceCard } from '@/modules/attendances';
import { DashboardView } from '@/modules/dashboard';

const mocks = vi.hoisted(() => ({
  todayGet: vi.fn(),
  rangeGet: vi.fn(),
  probeHealth: vi.fn(),
  authState: {
    user: { email: 'user@example.com' },
    isAuthenticated: true,
    isRegularUser: true,
    logoutAll: vi.fn(),
  },
}));

vi.mock('@/modules/auth', () => ({
  useAuth: () => mocks.authState,
}));

vi.mock('@/modules/siapkerja', () => ({
  SiapkerjaConnectCard: () => null,
  SiapkerjaConnectionSummary: () => null,
}));
vi.mock('@/modules/dashboard/internal/healthProbe', () => ({
  probeHealth: mocks.probeHealth,
}));
vi.mock('@/modules/dashboard/internal/ReadinessStrip', () => ({
  ReadinessStrip: () => null,
}));
vi.mock('@/modules/dashboard/internal/SystemSettingsLedger', () => ({
  SystemSettingsLedger: () => null,
}));
vi.mock('@/modules/dashboard/internal/CurrentSessionPanel', () => ({
  CurrentSessionPanel: () => null,
}));

vi.mock('@/lib/api', () => ({
  api: {
    attendances: {
      today: { get: mocks.todayGet },
      get: mocks.rangeGet,
    },
  },
}));

vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@tanstack/react-router')>();
  return {
    ...actual,
    Link: ({
      to,
      children,
      className,
    }: {
      to: string;
      children: ReactNode;
      className?: string;
    }) => createElement('a', { href: to, className }, children),
  };
});

const DAILY_LOG: MagangHubDailyLog = {
  id: 'log-1',
  date: '2026-12-11',
  activity: 'Reviewed the project plan',
  status: 'submitted',
  attendanceId: 'attendance-1',
  createdAt: '2026-12-11T02:00:00.000Z',
  updatedAt: null,
};

const ATTENDANCE: MagangHubAttendance = {
  id: 'attendance-1',
  date: '2026-12-11',
  status: 'ON_LEAVE',
  createdAt: '2026-12-11T01:00:00.000Z',
  approvalStatus: 'SUBMITTED',
  reviewedAt: null,
  leaveReason: 'Medical appointment',
  latitude: -6.2,
  longitude: 106.8,
  checkInTime: '08:02:15',
  checkOutTime: '17:10:00',
  notes: 'Appointment details reviewed',
  dailyLog: DAILY_LOG,
};

function jakartaToday(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value])
  );
  return `${values.year}-${values.month}-${values.day}`;
}

function toEnvelope<T>(data: T) {
  return { data: { data }, error: null };
}

const OTHER_TODAY_STATUSES: Array<{
  name: string;
  status: TodayAttendanceStatus;
  expected: string;
}> = [
  {
    name: 'scheduled off-day',
    status: { status: 'off_day', date: '2026-12-11', weekday: 'friday' },
    expected: 'Today is your scheduled off-day (friday).',
  },
  {
    name: 'national holiday',
    status: {
      status: 'holiday',
      date: '2026-12-11',
      holiday: {
        id: 'holiday-1',
        date: '2026-12-11',
        name: 'Founders Day',
        type: 'NATIONAL',
        isNational: true,
      },
    },
    expected: 'National holiday: Founders Day',
  },
  {
    name: 'disconnected account',
    status: {
      status: 'unconfigured',
      date: '2026-12-11',
      reason: 'siapkerja_not_connected',
    },
    expected: 'Connect your SiapKerja account to load attendance.',
  },
  {
    name: 'missing participant ID',
    status: {
      status: 'unconfigured',
      date: '2026-12-11',
      reason: 'participant_id_missing',
    },
    expected: 'Your SiapKerja profile is missing its participant ID.',
  },
  {
    name: 'service error',
    status: {
      status: 'error',
      date: '2026-12-11',
      message: 'Monev is unavailable.',
    },
    expected: 'Monev is unavailable.',
  },
];

beforeEach(() => {
  mocks.todayGet.mockReset();
  mocks.rangeGet.mockReset();
  mocks.probeHealth.mockReset();
  mocks.probeHealth.mockResolvedValue({ status: 'healthy' });
  mocks.authState.isAuthenticated = true;
  mocks.authState.isRegularUser = true;
});

afterEach(() => {
  cleanup();
});

describe('today attendance card', () => {
  it.each(OTHER_TODAY_STATUSES)(
    'renders the $name status',
    async ({ status, expected }) => {
      mocks.todayGet.mockResolvedValue(toEnvelope(status));

      render(<TodayAttendanceCard />);

      expect(await screen.findByText(expected)).toBeTruthy();
    }
  );

  it('shows recoverable API and network errors and retries', async () => {
    mocks.todayGet
      .mockResolvedValueOnce({
        data: null,
        error: { value: { error: { message: 'Monev says try again.' } } },
      })
      .mockRejectedValueOnce(new Error('Network is offline.'))
      .mockResolvedValueOnce(
        toEnvelope({
          status: 'not_yet_absent',
          date: jakartaToday(),
          clockInTime: '17:00',
        } satisfies TodayAttendanceStatus)
      );
    const user = userEvent.setup();

    render(<TodayAttendanceCard />);

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Monev says try again.'
    );
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Network is offline.'
    );
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText(/No attendance recorded yet/)).toBeTruthy();
  });

  it('shows the live status, refreshes manually, and links to the calendar', async () => {
    const today = jakartaToday();
    const status: TodayAttendanceStatus = {
      status: 'already_absent',
      date: today,
      attendance: { ...ATTENDANCE, date: today },
      dailyLog: { ...DAILY_LOG, date: today },
    };
    mocks.todayGet.mockResolvedValue(toEnvelope(status));
    const user = userEvent.setup();

    render(<TodayAttendanceCard />);

    expect(
      await screen.findByText(/Attendance recorded · ON_LEAVE/)
    ).toBeTruthy();
    expect(screen.getByText('Reviewed the project plan')).toBeTruthy();
    expect(screen.getByText('Check-in 08:02:15')).toBeTruthy();
    expect(
      screen
        .getByRole('link', { name: 'Calendar & history' })
        .getAttribute('href')
    ).toBe('/attendances');

    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(mocks.todayGet).toHaveBeenCalledTimes(2));
  });
});

describe('dashboard attendance status', () => {
  it('shows the card only to an authenticated user account', async () => {
    const today = jakartaToday();
    mocks.todayGet.mockResolvedValue(
      toEnvelope({
        status: 'not_yet_absent',
        date: today,
        clockInTime: '17:00',
      } satisfies TodayAttendanceStatus)
    );

    render(<DashboardView />);
    expect(
      await screen.findByRole('heading', { name: 'Today’s attendance' })
    ).toBeTruthy();
    expect(await screen.findByText(/No attendance recorded yet/)).toBeTruthy();
    await waitFor(() => {
      expect(
        screen
          .getByRole('button', { name: /Refresh Health/ })
          .hasAttribute('disabled')
      ).toBe(false);
    });

    cleanup();
    mocks.authState.isRegularUser = false;
    render(<DashboardView />);
    expect(
      screen.queryByRole('heading', { name: 'Today’s attendance' })
    ).toBeNull();
    await waitFor(() => {
      expect(
        screen
          .getByRole('button', { name: /Refresh Health/ })
          .hasAttribute('disabled')
      ).toBe(false);
    });
  });
});

describe('monthly attendance calendar', () => {
  it('loads the selected month and shows the complete record after selecting a day', async () => {
    const date = jakartaToday();
    const daysInMonth = new Date(
      Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0)
    ).getUTCDate();
    const otherDates = Array.from(
      { length: daysInMonth },
      (_, index) => `${date.slice(0, 8)}${String(index + 1).padStart(2, '0')}`
    )
      .filter((candidate) => candidate !== date)
      .slice(0, 3);
    const [presentDate, absentDate, unknownDate] = otherDates;
    mocks.rangeGet.mockResolvedValue(
      toEnvelope([
        { ...ATTENDANCE, date },
        {
          ...ATTENDANCE,
          id: 'attendance-present',
          date: presentDate ?? date,
          status: 'PRESENT',
          approvalStatus: 'APPROVED',
        },
        {
          ...ATTENDANCE,
          id: 'attendance-absent',
          date: absentDate ?? date,
          status: 'ABSENT',
          approvalStatus: null,
        },
        {
          ...ATTENDANCE,
          id: 'attendance-unknown',
          date: unknownDate ?? date,
          status: 'OK',
          approvalStatus: 'NEEDS_REVIEW',
        },
      ])
    );
    const user = userEvent.setup();

    render(<AttendanceView />);

    const day = await screen.findByRole('button', {
      name: `${date}, ON_LEAVE, SUBMITTED`,
    });
    await user.click(day);

    expect(screen.getByText('Attendance details')).toBeTruthy();
    expect(screen.getByText('ON_LEAVE')).toBeTruthy();
    expect(screen.getByText('SUBMITTED')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: `${presentDate}, PRESENT, APPROVED` })
    ).toBeTruthy();
    expect(
      screen.getByRole('button', {
        name: `${absentDate}, ABSENT, not reviewed`,
      })
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: `${unknownDate}, OK, NEEDS_REVIEW` })
    ).toBeTruthy();
    expect(screen.getByText('Medical appointment')).toBeTruthy();
    expect(screen.getByText('08:02:15')).toBeTruthy();
    expect(screen.getByText('17:10:00')).toBeTruthy();
    expect(screen.getByText('Appointment details reviewed')).toBeTruthy();
    expect(screen.getByText('-6.2, 106.8')).toBeTruthy();
    expect(
      document.querySelector('time[datetime="2026-12-11T01:00:00.000Z"]')
    ).not.toBeNull();

    expect(mocks.rangeGet).toHaveBeenCalledWith({
      $query: {
        startDate: expect.stringMatching(/^\d{4}-\d{2}-01$/),
        endDate: expect.any(String),
      },
    });
  });

  it('shows a recoverable range error and retries', async () => {
    mocks.rangeGet
      .mockResolvedValueOnce({
        data: null,
        error: { value: { error: { message: 'History is unavailable.' } } },
      })
      .mockResolvedValueOnce(toEnvelope([]));
    const user = userEvent.setup();

    render(<AttendanceView />);

    expect((await screen.findByRole('alert')).textContent).toBe(
      'History is unavailable.'
    );
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(
      await screen.findByText('No attendance records for this month.')
    ).toBeTruthy();
  });

  it('reloads a different month when navigating', async () => {
    mocks.rangeGet.mockResolvedValue(toEnvelope([]));
    const user = userEvent.setup();

    render(<AttendanceView />);
    await screen.findByText('No attendance records for this month.');

    await user.click(screen.getByRole('button', { name: 'Next month' }));
    await waitFor(() => expect(mocks.rangeGet).toHaveBeenCalledTimes(2));

    const firstRequest = mocks.rangeGet.mock.calls[0]?.[0];
    const secondRequest = mocks.rangeGet.mock.calls[1]?.[0];
    expect(secondRequest).not.toEqual(firstRequest);
  });
});
