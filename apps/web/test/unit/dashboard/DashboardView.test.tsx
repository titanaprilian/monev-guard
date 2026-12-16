import type { ReactNode } from 'react';
import { renderWithProviders, screen, waitFor, within } from '../../utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MagangHubAttendance } from '@repo/contracts';
import { DashboardView } from '@/modules/dashboard';

const mocks = vi.hoisted(() => ({
  guardGet: vi.fn(),
  attendanceGet: vi.fn(),
  logGet: vi.fn(),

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
      get: mocks.attendanceGet,
    },
    'log-rotations': { get: mocks.logGet },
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

function attendance(
  overrides: Partial<MagangHubAttendance>
): MagangHubAttendance {
  return {
    id: 'attendance-1',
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
    ...overrides,
  };
}

const QUEUE_ENTRIES = [
  {
    id: 'entry-1',
    activityLog: 'Wrote the morning standup summary note.',
    lessonLearned: 'Keep updates short.',
    obstacles: 'None today.',
    position: 1,
    used: false,
    usedAt: null,
    createdAt: new Date('2026-12-10T00:00:00.000Z'),
    updatedAt: new Date('2026-12-10T00:00:00.000Z'),
  },
  {
    id: 'entry-2',
    activityLog: 'Second queued activity.',
    lessonLearned: '',
    obstacles: '',
    position: 2,
    used: false,
    usedAt: null,
    createdAt: new Date('2026-12-10T00:00:00.000Z'),
    updatedAt: new Date('2026-12-10T00:00:00.000Z'),
  },
  {
    id: 'entry-3',
    activityLog: 'Third queued activity.',
    lessonLearned: '',
    obstacles: '',
    position: 3,
    used: false,
    usedAt: null,
    createdAt: new Date('2026-12-10T00:00:00.000Z'),
    updatedAt: new Date('2026-12-10T00:00:00.000Z'),
  },
  {
    id: 'entry-4',
    activityLog: 'Already submitted activity.',
    lessonLearned: '',
    obstacles: '',
    position: 4,
    used: true,
    usedAt: new Date('2026-12-12T10:00:00.000Z'),
    createdAt: new Date('2026-12-10T00:00:00.000Z'),
    updatedAt: new Date('2026-12-12T10:00:00.000Z'),
  },
];

let monthRecords: MagangHubAttendance[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  mocks.auth.user = {
    id: 'user-1',
    email: 'user@example.com',
    name: 'Regular User',
    role: 'user',
  };
  mocks.auth.isAuthenticated = true;
  mocks.auth.isRegularUser = true;
  const today = jakartaToday();
  const day = (prefix: string) => `${today.slice(0, 8)}${prefix}`;
  monthRecords = [
    attendance({ id: 'a-1', date: day('02'), status: 'PRESENT' }),
    attendance({ id: 'a-2', date: day('03'), status: 'PRESENT' }),
    attendance({ id: 'a-3', date: day('04'), status: 'ABSENT' }),
  ];

  mocks.guardGet.mockResolvedValue(response(GUARD_CONFIG));
  mocks.logGet.mockResolvedValue(response(QUEUE_ENTRIES));
  mocks.attendanceGet.mockImplementation(
    (args: { $query: { startDate: string; endDate: string } }) =>
      Promise.resolve(
        response(
          monthRecords.filter(
            (record) =>
              record.date >= args.$query.startDate &&
              record.date <= args.$query.endDate
          )
        )
      )
  );
});

describe('DashboardView (attendance timecard)', () => {
  it('anchors the page with the timecard heading, WIB context, and primary guard action', async () => {
    renderWithProviders(<DashboardView />);

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /attendance timecard/i,
      })
    ).toBeVisible();
    expect(screen.getByText(/Asia\/Jakarta \(WIB\)/)).toBeVisible();
    const action = screen.getByRole('link', { name: /auto-absen guard/i });
    expect(action).toHaveAttribute('href', '/guard');
    expect(action.className).toContain('bg-primary');
  });

  it('shows tonight, queue runway, and monthly record sheets with concrete proof', async () => {
    renderWithProviders(<DashboardView />);

    const tonight = await screen.findByRole('region', {
      name: /tonight/i,
    });
    expect(within(tonight).getByText('Armed')).toBeVisible();
    expect(within(tonight).getByText(/17:00 WIB/)).toBeVisible();

    const queue = screen.getByRole('region', { name: /logbook queue/i });
    expect(within(queue).getByText(/3 queued/)).toBeVisible();
    expect(within(queue).getByText(/1 used/)).toBeVisible();
    expect(
      within(queue).getByText(/Wrote the morning standup summary note/)
    ).toBeVisible();
    expect(within(queue).getByText(/#1 Next/)).toBeVisible();

    const monthly = screen.getByRole('region', { name: /this month/i });
    expect(within(monthly).getByText(/2 present/)).toBeVisible();
    expect(within(monthly).getByText(/1 absent/)).toBeVisible();
    expect(within(monthly).getByText(/3 records/)).toBeVisible();
  });

  it('lifts the summary sheets on hover', async () => {
    renderWithProviders(<DashboardView />);

    const tonight = await screen.findByRole('region', { name: /tonight/i });
    expect(tonight.className).toContain('sheet');
    expect(tonight.className).toContain('motion-safe:hover:-translate-y-[3px]');
    expect(tonight.className).toContain('hover:border-[var(--primary)]');
    expect(tonight.className).toContain('hover:shadow-sheet-hover');
  });

  it.each([
    {
      label: 'a paused guard',
      config: { ...GUARD_CONFIG, autoAbsen: false },
      badge: 'Paused',
    },
    {
      label: 'a disconnected account',
      config: { ...GUARD_CONFIG, siapkerjaConnected: false },
      badge: 'Setup incomplete',
    },
    {
      label: 'a guard without location',
      config: {
        ...GUARD_CONFIG,
        location: null,
        latitude: null,
        longitude: null,
      },
      badge: 'Setup incomplete',
    },
  ])('labels $label in the tonight sheet', async ({ config, badge }) => {
    mocks.guardGet.mockResolvedValue(response(config));
    renderWithProviders(<DashboardView />);

    const tonight = await screen.findByRole('region', { name: /tonight/i });
    expect(within(tonight).getByText(badge)).toBeVisible();
    if (!config.siapkerjaConnected) {
      expect(
        within(tonight).getByRole('link', {
          name: /connect siapkerja in account settings/i,
        })
      ).toHaveAttribute('href', '/profile');
    }
  });

  it('retries loading the summary sheets after an error', async () => {
    mocks.guardGet.mockRejectedValue(
      new Error('Guard settings are unavailable.')
    );
    const { user } = renderWithProviders(<DashboardView />);

    const tonight = await screen.findByRole('region', { name: /tonight/i });
    expect(await within(tonight).findByRole('alert')).toHaveTextContent(
      'Guard settings are unavailable.'
    );
    mocks.guardGet.mockResolvedValue(response(GUARD_CONFIG));
    await user.click(within(tonight).getByRole('button', { name: 'Retry' }));
    expect(await within(tonight).findByText('Armed')).toBeVisible();
  });

  it('shows an honest empty queue state', async () => {
    mocks.logGet.mockResolvedValue(response([]));
    renderWithProviders(<DashboardView />);

    const queue = await screen.findByRole('region', {
      name: /logbook queue/i,
    });
    expect(await within(queue).findByText(/queue empty/i)).toBeVisible();
    expect(within(queue).getByText(/0 queued/)).toBeVisible();
  });

  it('shows loading copy in the summary sheets', async () => {
    mocks.guardGet.mockReturnValue(new Promise(() => {}));
    renderWithProviders(<DashboardView />);

    const tonight = await screen.findByRole('region', { name: /tonight/i });
    expect(within(tonight).getByRole('status')).toHaveTextContent(/loading/i);
  });

  it('updates the adjacent day panel when a calendar day is selected', async () => {
    const { user } = renderWithProviders(<DashboardView />);
    const first = monthRecords[0]!;
    const [year, month, day] = first.date.split('-').map(Number);
    const label = new Intl.DateTimeFormat('en', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(year!, month! - 1, day!)));

    await user.click(
      await screen.findByRole('button', {
        name: new RegExp(`${label}, Present`),
      })
    );

    const panel = screen.getByRole('region', {
      name: /selected day details/i,
    });
    expect(within(panel).getByText('Present')).toBeVisible();
    expect(within(panel).getByText('Submitted')).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('pages the calendar to older records', async () => {
    const today = jakartaToday();
    const prev = new Date(
      Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, 0)
    );
    const prevKey = `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, '0')}`;
    monthRecords = [
      attendance({
        id: 'older',
        date: `${prevKey}-${String(prev.getUTCDate()).padStart(2, '0')}`,
        status: 'PRESENT',
      }),
    ];
    const { user } = renderWithProviders(<DashboardView />);

    await screen.findByRole('button', {
      name: new RegExp(`${today.slice(-2)}.*no attendance record`, 'i'),
    });
    await user.click(screen.getByRole('button', { name: /previous month/i }));

    expect(
      await screen.findByRole('button', {
        name: new RegExp(
          `${String(prev.getUTCDate()).padStart(2, '0')}.*PRESENT`,
          'i'
        ),
      })
    ).toBeVisible();
    await waitFor(() =>
      expect(mocks.attendanceGet).toHaveBeenCalledWith({
        $query: {
          startDate: `${prevKey}-01`,
          endDate: `${prevKey}-${String(prev.getUTCDate()).padStart(2, '0')}`,
        },
      })
    );
  });

  it('shows calm disconnected empty states and never calls the attendance endpoint when SiapKerja is disconnected', async () => {
    mocks.guardGet.mockResolvedValue(
      response({ ...GUARD_CONFIG, siapkerjaConnected: false })
    );
    mocks.attendanceGet.mockRejectedValue(new Error('SIAPKERJA_NOT_CONNECTED'));

    renderWithProviders(<DashboardView />);

    const monthly = await screen.findByRole('region', {
      name: /this month/i,
    });
    expect(
      await within(monthly).findByText(/connect your siapkerja account/i)
    ).toBeVisible();
    expect(
      within(monthly).getByRole('link', {
        name: /connect siapkerja in account settings/i,
      })
    ).toHaveAttribute('href', '/profile');
    expect(within(monthly).queryByRole('alert')).not.toBeInTheDocument();
    expect(
      within(monthly).queryByRole('button', { name: 'Retry' })
    ).not.toBeInTheDocument();

    const history = screen
      .getByRole('heading', { name: /attendance history/i })
      .closest('section');
    expect(history).not.toBeNull();
    expect(
      within(history!).getByText(/connect your siapkerja account/i)
    ).toBeVisible();
    expect(
      within(history!).getByRole('link', {
        name: /connect siapkerja in account settings/i,
      })
    ).toHaveAttribute('href', '/profile');
    expect(within(history!).queryByRole('alert')).not.toBeInTheDocument();
    expect(
      within(history!).queryByRole('button', { name: 'Retry' })
    ).not.toBeInTheDocument();

    expect(mocks.attendanceGet).not.toHaveBeenCalled();
  });

  it('fetches and renders attendance normally when SiapKerja is connected', async () => {
    renderWithProviders(<DashboardView />);

    const monthly = await screen.findByRole('region', {
      name: /this month/i,
    });
    expect(await within(monthly).findByText(/2 present/)).toBeVisible();
    expect(mocks.attendanceGet).toHaveBeenCalled();
    const history = screen
      .getByRole('heading', { name: /attendance history/i })
      .closest('section')!;
    expect(
      (await within(history).findAllByRole('button', { name: /present/i }))
        .length
    ).toBeGreaterThan(0);
  });

  it('does not expose diagnostics, system settings, or manual report actions', async () => {
    renderWithProviders(<DashboardView />);

    const tonight = await screen.findByRole('region', { name: /tonight/i });
    expect(await within(tonight).findByText('Armed')).toBeVisible();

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
  });
});

const READINESS_DISMISSED_KEY = 'monevguard:setup-readiness-dismissed';

const INCOMPLETE_GUARD = {
  ...GUARD_CONFIG,
  autoAbsen: false,
  location: null,
  latitude: null,
  longitude: null,
  siapkerjaConnected: false,
};

async function renderChecklist() {
  renderWithProviders(<DashboardView />);
  return screen.findByRole('region', { name: /live setup readiness/i });
}

function stepItem(checklist: HTMLElement, title: RegExp): HTMLElement {
  const item = within(checklist).getByText(title).closest('li');
  expect(item).not.toBeNull();
  return item as HTMLElement;
}

describe('Setup readiness checklist and How it works dialog', () => {
  it('shows 0/3 with all steps pending and links for incomplete steps', async () => {
    mocks.guardGet.mockResolvedValue(response(INCOMPLETE_GUARD));
    mocks.logGet.mockResolvedValue(response([]));

    const checklist = await renderChecklist();

    expect(within(checklist).getByText('0/3')).toBeVisible();
    for (const title of [
      /connect siapkerja/i,
      /stock your logbook queue/i,
      /configure location & arm auto-absen/i,
    ]) {
      expect(stepItem(checklist, title)).toHaveTextContent(/pending/i);
      expect(stepItem(checklist, title)).not.toHaveTextContent(/complete/i);
    }
    expect(
      within(stepItem(checklist, /connect siapkerja/i)).getByRole('link', {
        name: /account settings/i,
      })
    ).toHaveAttribute('href', '/profile');
    expect(
      within(stepItem(checklist, /stock your logbook queue/i)).getByRole(
        'link',
        { name: /log rotation/i }
      )
    ).toHaveAttribute('href', '/log-rotations');
    expect(
      within(
        stepItem(checklist, /configure location & arm auto-absen/i)
      ).getByRole('link', { name: /auto-absen guard/i })
    ).toHaveAttribute('href', '/guard');
  });

  it('shows 1/3 when only SiapKerja is connected', async () => {
    mocks.guardGet.mockResolvedValue(
      response({ ...INCOMPLETE_GUARD, siapkerjaConnected: true })
    );
    mocks.logGet.mockResolvedValue(response([]));

    const checklist = await renderChecklist();

    expect(within(checklist).getByText('1/3')).toBeVisible();
    expect(stepItem(checklist, /connect siapkerja/i)).toHaveTextContent(
      /complete/i
    );
    expect(
      within(stepItem(checklist, /connect siapkerja/i)).queryByRole('link')
    ).not.toBeInTheDocument();
    expect(stepItem(checklist, /stock your logbook queue/i)).toHaveTextContent(
      /pending/i
    );
    expect(
      stepItem(checklist, /configure location & arm auto-absen/i)
    ).toHaveTextContent(/pending/i);
  });

  it('shows 2/3 when SiapKerja is connected and the queue is stocked', async () => {
    mocks.guardGet.mockResolvedValue(
      response({ ...INCOMPLETE_GUARD, siapkerjaConnected: true })
    );
    mocks.logGet.mockResolvedValue(response(QUEUE_ENTRIES));

    const checklist = await renderChecklist();

    expect(within(checklist).getByText('2/3')).toBeVisible();
    expect(stepItem(checklist, /connect siapkerja/i)).toHaveTextContent(
      /complete/i
    );
    expect(stepItem(checklist, /stock your logbook queue/i)).toHaveTextContent(
      /complete/i
    );
    expect(
      stepItem(checklist, /configure location & arm auto-absen/i)
    ).toHaveTextContent(/pending/i);
  });

  it('hides the checklist at 3/3 with the all-complete fixture', async () => {
    renderWithProviders(<DashboardView />);

    const tonight = await screen.findByRole('region', { name: /tonight/i });
    expect(await within(tonight).findByText('Armed')).toBeVisible();
    expect(
      screen.queryByRole('region', { name: /live setup readiness/i })
    ).not.toBeInTheDocument();
    expect(screen.queryByText('3/3')).not.toBeInTheDocument();
  });

  it('marks step 3 complete independently of SiapKerja and queue progress', async () => {
    mocks.guardGet.mockResolvedValue(
      response({ ...GUARD_CONFIG, siapkerjaConnected: false })
    );
    mocks.logGet.mockResolvedValue(response([]));

    const checklist = await renderChecklist();

    expect(within(checklist).getByText('1/3')).toBeVisible();
    expect(stepItem(checklist, /connect siapkerja/i)).toHaveTextContent(
      /pending/i
    );
    expect(stepItem(checklist, /stock your logbook queue/i)).toHaveTextContent(
      /pending/i
    );
    expect(
      stepItem(checklist, /configure location & arm auto-absen/i)
    ).toHaveTextContent(/complete/i);
  });

  it.each([
    {
      label: 'latitude is null',
      config: { ...GUARD_CONFIG, latitude: null },
    },
    {
      label: 'longitude is null',
      config: { ...GUARD_CONFIG, longitude: null },
    },
    {
      label: 'location is null',
      config: { ...GUARD_CONFIG, location: null },
    },
  ])(
    'keeps step 3 pending when $label despite Auto-Absen being on',
    async ({ config }) => {
      mocks.guardGet.mockResolvedValue(response(config));
      mocks.logGet.mockResolvedValue(response(QUEUE_ENTRIES));

      const checklist = await renderChecklist();

      expect(within(checklist).getByText('2/3')).toBeVisible();
      expect(
        stepItem(checklist, /configure location & arm auto-absen/i)
      ).toHaveTextContent(/pending/i);
    }
  );

  it('dismisses the checklist, persists dismissal, and stays hidden after remount', async () => {
    mocks.guardGet.mockResolvedValue(response(INCOMPLETE_GUARD));
    mocks.logGet.mockResolvedValue(response([]));
    const first = renderWithProviders(<DashboardView />);
    const checklist = await screen.findByRole('region', {
      name: /live setup readiness/i,
    });

    await first.user.click(
      within(checklist).getByRole('button', { name: /dismiss/i })
    );

    expect(
      screen.queryByRole('region', { name: /live setup readiness/i })
    ).not.toBeInTheDocument();
    expect(localStorage.getItem(READINESS_DISMISSED_KEY)).toBe('true');

    first.unmount();
    renderWithProviders(<DashboardView />);
    const tonight = await screen.findByRole('region', { name: /tonight/i });
    expect(await within(tonight).findByText('Paused')).toBeVisible();
    expect(
      screen.queryByRole('region', { name: /live setup readiness/i })
    ).not.toBeInTheDocument();
  });

  it('shows neither checklist nor How it works button to an admin', async () => {
    mocks.auth.user = {
      id: 'admin-1',
      email: 'admin@example.com',
      name: 'Admin',
      role: 'admin',
    };
    mocks.auth.isRegularUser = false;
    mocks.guardGet.mockResolvedValue(response(INCOMPLETE_GUARD));
    mocks.logGet.mockResolvedValue(response([]));

    renderWithProviders(<DashboardView />);

    expect(
      await screen.findByRole('heading', { name: /attendance timecard/i })
    ).toBeVisible();
    expect(
      screen.queryByRole('region', { name: /live setup readiness/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /how it works/i })
    ).not.toBeInTheDocument();
  });

  it('opens the How it works dialog with the shared 3-step explainer', async () => {
    const { user } = renderWithProviders(<DashboardView />);

    const trigger = await screen.findByRole('button', {
      name: /how it works/i,
    });
    expect(trigger).toBeVisible();
    await user.click(trigger);

    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByRole('heading', { name: /how it works/i })
    ).toBeVisible();
    expect(within(dialog).getByText(/17:00–23:00 WIB/)).toBeVisible();
    expect(within(dialog).getByText(/≥100 characters/)).toBeVisible();
    expect(within(dialog).getByText(/encrypted/i)).toBeVisible();
    expect(within(dialog).getByText(/SSO/)).toBeVisible();

    await user.click(within(dialog).getByRole('button', { name: /close/i }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    );
  });
});
