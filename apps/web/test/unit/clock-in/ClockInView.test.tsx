import type { ReactNode } from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderWithProviders, screen, waitFor } from '../../utils';
import type {
  ClockInDryRunResult,
  ClockInLogEntry,
  ClockInExecutionResult,
  LogRotationEntry,
} from '@repo/contracts';
import { ClockInView } from '@/modules/clock-in';

const mockDryRun = vi.fn();
const mockExecute = vi.fn();
const mockLogs = vi.fn();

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

vi.mock('@/lib/api', () => ({
  api: {
    'clock-in': {
      'dry-run': { post: (...args: unknown[]) => mockDryRun(...args) },
      post: (...args: unknown[]) => mockExecute(...args),
      logs: { get: (...args: unknown[]) => mockLogs(...args) },
    },
  },
}));

const firstEntry: LogRotationEntry = {
  id: 'entry-1',
  activityLog: 'Completed the planned work and documented the result.',
  lessonLearned: 'Validated the changes against the requirements.',
  obstacles: 'No unexpected obstacles were encountered.',
  position: 1,
  used: false,
  usedAt: null,
  createdAt: new Date('2026-12-10T10:00:00.000Z'),
  updatedAt: new Date('2026-12-10T10:00:00.000Z'),
};
const secondEntry: LogRotationEntry = {
  ...firstEntry,
  id: 'entry-2',
  position: 2,
};
const readyPreview: ClockInDryRunResult = {
  date: '2026-12-11',
  state: 'ready',
  guard: { status: 'allowed' },
  location: {
    name: 'Office Jakarta',
    latitude: -6.2,
    longitude: 106.8,
    fromProfile: true,
  },
  attendanceId: null,
  queuedEntries: [firstEntry, secondEntry],
  selectedEntryId: 'entry-1',
  holidayWarning: null,
};
const audit: ClockInLogEntry = {
  id: 'audit-1',
  userId: 'user-1',
  date: '2026-12-10',
  mode: 'manual',
  outcome: 'succeeded',
  reason: null,
  logRotationEntryId: 'entry-2',
  monevAttendanceId: 'attendance-2',
  createdAt: new Date('2026-12-10T08:00:00.000Z'),
};
const successfulExecution: ClockInExecutionResult = {
  outcome: 'succeeded',
  log: audit,
};

function response<T>(data: T) {
  return { data: { data }, error: null };
}

function configureApi(preview = readyPreview) {
  mockDryRun.mockResolvedValue(response(preview));
  mockExecute.mockResolvedValue(response(successfulExecution));
  mockLogs.mockResolvedValue(response([audit]));
}

describe('ClockInView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    configureApi();
  });

  it('shows a live preview, the #1 queued entry, location, and recent audit', async () => {
    renderWithProviders(<ClockInView />);

    expect(await screen.findByText('Office Jakarta')).toBeInTheDocument();
    expect(screen.getByText(/-6.2, 106.8/)).toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: /#1.*next/i })
    ).toBeInTheDocument();
    expect(screen.getByText(firstEntry.activityLog)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /manage log rotations/i })
    ).toHaveAttribute('href', '/log-rotations');
    expect(
      screen.getByRole('button', { name: /submit clock-in/i })
    ).toBeEnabled();
    expect(screen.getByText(/attendance-2/)).toBeInTheDocument();
  });

  it('requires the explicit override action when the guard skips today', async () => {
    configureApi({
      ...readyPreview,
      state: 'guarded',
      guard: { status: 'blocked', reason: 'off_day', holiday: null },
    });
    const { user } = renderWithProviders(<ClockInView />);

    expect(await screen.findByText(/today is an off-day/i)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /submit clock-in/i })
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: /submit anyway \(override guard\)/i })
    );

    await waitFor(() => {
      expect(mockExecute).toHaveBeenCalledWith({
        force: true,
        logRotationEntryId: 'entry-1',
      });
    });
  });

  it('lets the user choose a different queued entry and refreshes the preview', async () => {
    const { user } = renderWithProviders(<ClockInView />);
    await screen.findByRole('button', { name: /submit clock-in/i });

    await user.selectOptions(
      screen.getByLabelText(/queued log entry/i),
      'entry-2'
    );

    await waitFor(() => {
      expect(mockDryRun).toHaveBeenLastCalledWith({
        logRotationEntryId: 'entry-2',
      });
    });
  });

  it('disables submission when the queue is empty and links to queue management', async () => {
    configureApi({
      ...readyPreview,
      state: 'queue_empty',
      queuedEntries: [],
      selectedEntryId: null,
    });
    renderWithProviders(<ClockInView />);

    expect(
      await screen.findByText(
        'No unused log entries. Add one in Log Rotation before submitting.'
      )
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /submit clock-in/i })
    ).toBeDisabled();
    expect(
      screen.getByRole('link', { name: /manage log rotations/i })
    ).toBeInTheDocument();
  });
});
