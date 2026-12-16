import type { ReactNode } from 'react';
import { act, renderWithProviders, screen, waitFor, within } from '../../utils';

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  MagangHubAttendance,
  TodayAttendanceStatus,
} from '@repo/contracts';
import { AttendanceHistory, TodayAttendanceCard } from '@/modules/attendances';

const mocks = vi.hoisted(() => ({
  todayGet: vi.fn(),
  rangeGet: vi.fn(),
  guardGet: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  api: {
    attendances: {
      today: { get: mocks.todayGet },
      get: mocks.rangeGet,
    },
    guard: { get: mocks.guardGet },
  },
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

const ATTENDANCE: MagangHubAttendance = {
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
  checkOutTime: '17:10:00',
  notes: 'Reviewed by the supervisor',
  dailyLog: {
    id: 'log-1',
    date: '2026-12-13',
    activity: 'Daily report content stays on Monev.',
    status: 'submitted',
    attendanceId: 'attendance-1',
    createdAt: '2026-12-13T02:00:00.000Z',
    updatedAt: null,
  },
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

function response<T>(data: T) {
  return { data: { data }, error: null };
}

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

function detailPanel() {
  return screen.getByRole('region', { name: /selected day details/i });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.todayGet.mockResolvedValue(
    response({
      status: 'already_absent',
      date: jakartaToday(),
      attendance: { ...ATTENDANCE, date: jakartaToday() },
      dailyLog: ATTENDANCE.dailyLog ?? null,
    } satisfies TodayAttendanceStatus)
  );
  mocks.rangeGet.mockResolvedValue(response([]));
  mocks.guardGet.mockResolvedValue(response(GUARD_CONFIG));
});

describe('today attendance', () => {
  it('shows attendance outcome without showing or submitting a daily log', async () => {
    renderWithProviders(<TodayAttendanceCard />);

    expect(await screen.findByText('Attendance recorded')).toBeVisible();
    expect(screen.getByText('Present')).toBeVisible();
    expect(screen.getByText(/Check-in 08:02:15/)).toBeVisible();
    expect(
      screen.queryByText('Daily report content stays on Monev.')
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /submit clock-in|submit report/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /calendar & history/i })
    ).not.toBeInTheDocument();
  });

  it.each([
    [
      'off-day',
      { status: 'off_day', date: '2026-12-11', weekday: 'friday' },
      'Today is your scheduled off-day (friday).',
    ],
    [
      'holiday',
      {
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
      'National holiday: Founders Day',
    ],
    [
      'not-yet-recorded',
      { status: 'not_yet_absent', date: '2026-12-11', clockInTime: '17:00' },
      /No attendance recorded yet/,
    ],
    [
      'unconfigured',
      {
        status: 'unconfigured',
        date: '2026-12-11',
        reason: 'siapkerja_not_connected',
      },
      /Connect your SiapKerja account/,
    ],
    [
      'missing participant ID',
      {
        status: 'unconfigured',
        date: '2026-12-11',
        reason: 'missing_participant_id',
      },
      'Your SiapKerja profile is missing its participant ID.',
    ],
    [
      'upstream error',
      {
        status: 'error',
        date: '2026-12-11',
        message: 'Monev returned an error.',
      },
      'Monev returned an error.',
    ],
  ] as const)('shows the %s result', async (_name, status, expected) => {
    mocks.todayGet.mockResolvedValue(response(status));

    renderWithProviders(<TodayAttendanceCard />);

    expect(await screen.findByText(expected)).toBeVisible();
    if (
      status.status === 'unconfigured' &&
      status.reason === 'siapkerja_not_connected'
    ) {
      expect(
        screen.getByRole('link', {
          name: /connect siapkerja in account settings/i,
        })
      ).toHaveAttribute('href', '/profile');
    }
  });

  it('retries a failed attendance check', async () => {
    mocks.todayGet
      .mockRejectedValueOnce(new Error('Monev is offline.'))
      .mockResolvedValueOnce(
        response({
          status: 'not_yet_absent',
          date: jakartaToday(),
          clockInTime: '17:00',
        } satisfies TodayAttendanceStatus)
      );
    const { user } = renderWithProviders(<TodayAttendanceCard />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Monev is offline.'
    );
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText(/No attendance recorded yet/)).toBeVisible();
  });

  it('refreshes today’s attendance from the Refresh button', async () => {
    mocks.todayGet.mockResolvedValueOnce(
      response({
        status: 'not_yet_absent',
        date: jakartaToday(),
        clockInTime: '17:00',
      } satisfies TodayAttendanceStatus)
    );
    const { user } = renderWithProviders(<TodayAttendanceCard />);

    expect(await screen.findByText(/No attendance recorded yet/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByText('Attendance recorded')).toBeVisible();
    expect(screen.getByText('Present')).toBeVisible();
    expect(mocks.todayGet).toHaveBeenCalledTimes(2);
  });
});

describe('attendance history', () => {
  it('renders the tactile calendar and updates the adjacent panel while loading', async () => {
    let resolveRange!: (value: {
      data: { data: MagangHubAttendance[] };
      error: null;
    }) => void;
    mocks.rangeGet.mockReturnValue(
      new Promise((resolve) => {
        resolveRange = resolve;
      })
    );
    const { user } = renderWithProviders(<AttendanceHistory />);
    const today = jakartaToday();
    const todayNumber = Number(today.slice(-2));

    expect(
      screen.getByRole('table', { name: /attendance calendar/i })
    ).toBeVisible();
    expect(
      screen.getByRole('heading', { name: /attendance history/i })
    ).toBeVisible();
    expect(detailPanel()).toBeVisible();
    expect(within(detailPanel()).getByText(/select a day/i)).toBeVisible();
    const day = screen.getByRole('button', {
      name: new RegExp(`${todayNumber}.*attendance loading`, 'i'),
    });
    await user.click(day);

    expect(within(detailPanel()).getByRole('status')).toHaveTextContent(
      /loading attendance details/i
    );

    await act(async () => {
      resolveRange(response([{ ...ATTENDANCE, date: today }]));
    });

    expect(await within(detailPanel()).findByText('Present')).toBeVisible();
    expect(
      within(detailPanel()).getByText('Reviewed by the supervisor')
    ).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('explains the attendance markers used in the calendar', async () => {
    renderWithProviders(<AttendanceHistory />);

    const legend = await screen.findByRole('group', {
      name: /attendance status legend/i,
    });
    expect(within(legend).getByText('Present')).toBeVisible();
    expect(within(legend).getByText('Absent')).toBeVisible();
    expect(within(legend).getByText('Leave, permit, or sick')).toBeVisible();
    expect(within(legend).getByText('Other')).toBeVisible();
  });

  it('marks verified days with an emerald ink-stamp ring and selected days as filled', async () => {
    const today = jakartaToday();
    mocks.rangeGet.mockResolvedValue(
      response([{ ...ATTENDANCE, date: today }])
    );
    const { user } = renderWithProviders(<AttendanceHistory />);
    const todayNumber = Number(today.slice(-2));

    const verifiedDay = await screen.findByRole('button', {
      name: new RegExp(`${todayNumber}.*Present`, 'i'),
    });
    expect(verifiedDay).toHaveClass('rounded-[12px]');
    expect(verifiedDay).toHaveClass('ring-[var(--success)]');
    expect(verifiedDay).toHaveClass('ring-inset');
    expect(verifiedDay).toHaveAttribute('aria-pressed', 'false');

    await user.click(verifiedDay);

    expect(verifiedDay).toHaveClass('bg-[var(--primary)]');
    expect(verifiedDay).toHaveAttribute('aria-pressed', 'true');
    const marker = verifiedDay.querySelector('[aria-hidden="true"]');
    expect(marker).toHaveClass('ring-[var(--primary-fg)]');
  });

  it('marks absent days with a vermilion ring', async () => {
    const today = jakartaToday();
    mocks.rangeGet.mockResolvedValue(
      response([{ ...ATTENDANCE, date: today, status: 'ABSENT' }])
    );
    renderWithProviders(<AttendanceHistory />);
    const todayNumber = Number(today.slice(-2));

    const absentDay = await screen.findByRole('button', {
      name: new RegExp(`${todayNumber}.*Absent`, 'i'),
    });
    expect(absentDay).toHaveClass('ring-[var(--error)]');
  });

  it('shows read-only attendance and logbook details in the adjacent panel', async () => {
    const today = jakartaToday();
    mocks.rangeGet.mockResolvedValue(
      response([
        {
          ...ATTENDANCE,
          date: today,
          dailyLog: {
            ...ATTENDANCE.dailyLog!,
            activity: 'Built the calendar panel this morning.',
            lessonLearned: 'Panels beat dialogs for quick scanning.',
            obstacles: 'None blocking.',
          },
        },
      ])
    );
    const { user } = renderWithProviders(<AttendanceHistory />);
    const todayNumber = Number(today.slice(-2));
    await user.click(
      await screen.findByRole('button', {
        name: new RegExp(`${todayNumber}.*Present`, 'i'),
      })
    );

    const panel = detailPanel();
    expect(
      within(panel).getByRole('heading', { name: /attendance for/i })
    ).toBeVisible();
    expect(within(panel).getByText('Present')).toBeVisible();
    expect(within(panel).getByText('Submitted')).toBeVisible();
    expect(
      within(panel).getByText('Built the calendar panel this morning.')
    ).toBeVisible();
    expect(
      within(panel).getByText('Panels beat dialogs for quick scanning.')
    ).toBeVisible();
    expect(within(panel).getByText('None blocking.')).toBeVisible();
    expect(within(panel).getByText('Reviewed by the supervisor')).toBeVisible();
    expect(
      within(panel).queryByRole('button', {
        name: /submit clock-in|edit|delete/i,
      })
    ).not.toBeInTheDocument();
  });

  it('distinguishes a day without a record from recorded absence', async () => {
    const today = jakartaToday();
    const todayNumber = Number(today.slice(-2));
    const emptyDay = todayNumber === 1 ? 2 : 1;
    mocks.rangeGet.mockResolvedValue(
      response([{ ...ATTENDANCE, date: today, status: 'ABSENT' }])
    );
    const { user } = renderWithProviders(<AttendanceHistory />);

    await user.click(
      await screen.findByRole('button', {
        name: new RegExp(`${todayNumber}.*Absent`, 'i'),
      })
    );
    expect(within(detailPanel()).getByText('Absent')).toBeVisible();

    await user.click(
      screen.getByRole('button', {
        name: new RegExp(
          `\\b${emptyDay},\\s*\\d{4}, no attendance record`,
          'i'
        ),
      })
    );

    expect(
      within(detailPanel()).getByText('No attendance record for this date.')
    ).toBeVisible();
    expect(within(detailPanel()).queryByText('Absent')).not.toBeInTheDocument();
  });

  it('selects a day with the keyboard and updates the panel', async () => {
    const today = jakartaToday();
    mocks.rangeGet.mockResolvedValue(
      response([{ ...ATTENDANCE, date: today }])
    );
    const { user } = renderWithProviders(<AttendanceHistory />);
    const todayNumber = Number(today.slice(-2));

    const day = await screen.findByRole('button', {
      name: new RegExp(`${todayNumber}.*Present`, 'i'),
    });
    day.focus();
    await user.keyboard('{Enter}');

    expect(day).toHaveAttribute('aria-pressed', 'true');
    expect(within(detailPanel()).getByText('Present')).toBeVisible();
  });

  it('keeps the calendar visible while a new month loads', async () => {
    const today = jakartaToday();
    const todayNumber = Number(today.slice(-2));
    mocks.rangeGet
      .mockResolvedValueOnce(
        response([{ ...ATTENDANCE, date: today, status: 'PRESENT' }])
      )
      .mockReturnValueOnce(new Promise(() => {}));
    const { user } = renderWithProviders(<AttendanceHistory />);

    expect(
      await screen.findByRole('button', {
        name: new RegExp(`${todayNumber}.*Present`, 'i'),
      })
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: /previous month/i }));

    expect(
      screen.getByRole('table', { name: /attendance calendar/i })
    ).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent(
      /loading attendance history/i
    );
    expect(
      screen.queryByRole('button', { name: /Present/i })
    ).not.toBeInTheDocument();
    expect(mocks.rangeGet).toHaveBeenCalledTimes(2);
  });

  it('loads an older month in place', async () => {
    mocks.rangeGet.mockResolvedValue(response([]));
    const { user } = renderWithProviders(<AttendanceHistory />);
    await screen.findByText('No attendance records for this month.');

    const currentRequest = mocks.rangeGet.mock.calls[0]?.[0];
    await user.click(screen.getByRole('button', { name: /previous month/i }));
    await waitFor(() => expect(mocks.rangeGet).toHaveBeenCalledTimes(2));

    const olderRequest = mocks.rangeGet.mock.calls[1]?.[0];
    expect(olderRequest).not.toEqual(currentRequest);
    expect(olderRequest.$query.startDate).toMatch(/^\d{4}-\d{2}-01$/);
    expect(olderRequest.$query.endDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('keeps the calendar available and retries from the detail panel after an error', async () => {
    mocks.rangeGet
      .mockRejectedValueOnce(new Error('History is unavailable.'))
      .mockResolvedValueOnce(response([]));
    const { user } = renderWithProviders(<AttendanceHistory />);
    const todayNumber = Number(jakartaToday().slice(-2));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'History is unavailable.'
    );
    expect(
      screen.getByRole('table', { name: /attendance calendar/i })
    ).toBeVisible();
    await user.click(
      screen.getByRole('button', {
        name: new RegExp(`${todayNumber}.*attendance unavailable`, 'i'),
      })
    );

    const panel = detailPanel();
    expect(within(panel).getByRole('alert')).toHaveTextContent(
      'History is unavailable.'
    );
    await user.click(within(panel).getByRole('button', { name: 'Retry' }));
    expect(
      await within(panel).findByText('No attendance record for this date.')
    ).toBeVisible();
    expect(mocks.rangeGet).toHaveBeenCalledTimes(2);
  });

  it('highlights today, aligns pagination labels, jumps back with Today, and maps ON_LEAVE', async () => {
    const today = jakartaToday();
    const todayNumber = Number(today.slice(-2));
    const otherDayNumber = todayNumber === 1 ? 2 : 1;
    const otherDate = `${today.slice(0, 8)}${String(otherDayNumber).padStart(2, '0')}`;
    mocks.rangeGet.mockResolvedValue(
      response([
        { ...ATTENDANCE, date: today, status: 'ON_LEAVE' },
        {
          ...ATTENDANCE,
          id: 'attendance-2',
          date: otherDate,
          status: 'HALF_DAY' as MagangHubAttendance['status'],
        },
      ])
    );
    const { user } = renderWithProviders(<AttendanceHistory />);

    const todayButton = await screen.findByRole('button', {
      name: new RegExp(`${todayNumber}.*On leave`, 'i'),
    });
    expect(todayButton).toHaveAttribute('aria-current', 'date');
    expect(todayButton).toHaveClass('font-semibold');
    expect(todayButton).toHaveClass('ring-[var(--warning)]');

    const prevButton = screen.getByRole('button', { name: 'Previous month' });
    const nextButton = screen.getByRole('button', { name: 'Next month' });
    expect(prevButton).toHaveTextContent('Previous');
    expect(nextButton).toHaveTextContent('Next');
    expect(nextButton).toBeDisabled();
    expect(
      screen.queryByRole('button', { name: 'Today' })
    ).not.toBeInTheDocument();

    await user.click(todayButton);
    expect(todayButton).toHaveClass('bg-[var(--primary)]');
    const marker = todayButton.querySelector('[aria-hidden="true"]');
    expect(marker).toBeTruthy();
    expect(within(detailPanel()).getByText('On leave')).toBeVisible();

    const otherButton = screen.getByRole('button', {
      name: new RegExp(`${otherDayNumber}.*Half day`, 'i'),
    });
    await user.click(otherButton);
    const otherMarker = otherButton.querySelector('[aria-hidden="true"]');
    expect(otherMarker).toHaveClass('bg-[var(--primary-fg)]');
    expect(within(detailPanel()).getByText('Half Day')).toBeVisible();

    await user.click(prevButton);

    const jumpTodayButton = await screen.findByRole('button', {
      name: 'Today',
    });
    expect(nextButton).toBeEnabled();
    await user.click(jumpTodayButton);
    expect(
      screen.queryByRole('button', { name: 'Today' })
    ).not.toBeInTheDocument();
  });

  it('shows a calm disconnected empty state without calling the range endpoint when the guard reports no SiapKerja connection', async () => {
    mocks.guardGet.mockResolvedValue(
      response({ ...GUARD_CONFIG, siapkerjaConnected: false })
    );
    mocks.rangeGet.mockRejectedValue(new Error('SIAPKERJA_NOT_CONNECTED'));

    renderWithProviders(<AttendanceHistory />);

    expect(
      await screen.findByText(/connect your siapkerja account/i)
    ).toBeVisible();
    expect(
      screen.getByRole('link', {
        name: /connect siapkerja in account settings/i,
      })
    ).toHaveAttribute('href', '/profile');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Retry' })
    ).not.toBeInTheDocument();
    expect(mocks.rangeGet).not.toHaveBeenCalled();
  });

  it('skips the range endpoint while disconnected via prop and fetches once connected', async () => {
    const { rerender } = renderWithProviders(
      <AttendanceHistory siapkerjaConnected={false} />
    );

    expect(
      await screen.findByText(/connect your siapkerja account/i)
    ).toBeVisible();
    expect(mocks.rangeGet).not.toHaveBeenCalled();

    rerender(<AttendanceHistory siapkerjaConnected={true} />);

    expect(
      await screen.findByText('No attendance records for this month.')
    ).toBeVisible();
    expect(mocks.rangeGet).toHaveBeenCalledTimes(1);
  });
});
