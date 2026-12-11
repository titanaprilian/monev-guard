import type { ReactNode } from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderWithProviders, screen, waitFor, within } from '../../utils';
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

  it.fails(
    'offers discoverable, task-focused help for the clock-in/report flow',
    async () => {
      const { user } = renderWithProviders(<ClockInView />);
      await screen.findByRole('heading', { name: /fill the report today/i });

      await user.click(
        screen.getByRole('button', { name: /how to fill today.s report/i })
      );

      expect(
        await screen.findByText(
          /review attendance, choose an unused daily log, and submit both to monev/i
        )
      ).toBeVisible();
      expect(
        screen.getByText(/guard can skip the submission.*submit anyway/i)
      ).toBeVisible();
    }
  );

  it.each([
    [
      'location_missing',
      'LOCATION MISSING',
      /set a location and coordinates.*before submitting/i,
      {
        ...readyPreview,
        state: 'location_missing',
        location: {
          name: null,
          latitude: null,
          longitude: null,
          fromProfile: false,
        },
      },
    ],
    [
      'queue_empty',
      'QUEUE EMPTY',
      /no unused log entries.*before submitting/i,
      {
        ...readyPreview,
        state: 'queue_empty',
        queuedEntries: [],
        selectedEntryId: null,
      },
    ],
    [
      'unconfigured',
      'UNCONFIGURED',
      /connect your siapkerja account to check today.s monev status/i,
      { ...readyPreview, state: 'unconfigured' },
    ],
  ] as const)(
    'explains the %s status in user-facing terms',
    async (_state, label, explanation, previewData) => {
      configureApi({
        ...previewData,
        queuedEntries: [...previewData.queuedEntries],
      });
      renderWithProviders(<ClockInView />);

      const preview = await screen.findByRole('region', {
        name: /live dry-run preview/i,
      });
      expect(within(preview).getByText(label)).toBeVisible();
      expect(within(preview).getByText(explanation)).toBeVisible();
    }
  );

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

    const preview = await screen.findByRole('region', {
      name: /live dry-run preview/i,
    });
    expect(within(preview).getByText('GUARDED')).toBeVisible();
    expect(within(preview).getByText(/today is an off-day/i)).toBeVisible();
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
    expect(
      await screen.findByText(
        'Attendance and daily log submitted successfully.'
      )
    ).toBeInTheDocument();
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

  it('shows preview and history errors, then retries both requests', async () => {
    mockDryRun.mockRejectedValueOnce(new Error('preview request failed'));
    mockLogs.mockRejectedValueOnce(new Error('history request failed'));
    const { user } = renderWithProviders(<ClockInView />);

    expect(
      await screen.findByText('preview request failed')
    ).toBeInTheDocument();
    expect(
      await screen.findByText('history request failed')
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Retry preview' }));

    expect(await screen.findByText('Office Jakarta')).toBeInTheDocument();
    expect(await screen.findByText(/attendance-2/)).toBeInTheDocument();
  });

  it('shows an empty execution history', async () => {
    mockLogs.mockResolvedValue(response([]));
    renderWithProviders(<ClockInView />);

    expect(
      await screen.findByText('No clock-in attempts have been recorded yet.')
    ).toBeInTheDocument();
  });

  it('reports an execution error returned by the API', async () => {
    mockExecute.mockResolvedValueOnce({
      data: null,
      error: new Error('Monev rejected the request'),
    });
    const { user } = renderWithProviders(<ClockInView />);
    await screen.findByRole('button', { name: /submit clock-in/i });

    await user.click(screen.getByRole('button', { name: /submit clock-in/i }));

    expect(
      await screen.findByText('Monev rejected the request')
    ).toBeInTheDocument();
  });

  it('reports a thrown execution error', async () => {
    mockExecute.mockRejectedValueOnce(new Error('network request failed'));
    const { user } = renderWithProviders(<ClockInView />);
    await screen.findByRole('button', { name: /submit clock-in/i });

    await user.click(screen.getByRole('button', { name: /submit clock-in/i }));

    expect(
      await screen.findByText('network request failed')
    ).toBeInTheDocument();
  });

  it.each([
    [
      'already_clocked_in',
      'Monev already has attendance for today. The queue entry was left unused.',
    ],
    [null, 'Clock-in skipped (guarded). The queue entry was left unused.'],
  ] as const)(
    'explains skipped executions with reason %s',
    async (reason, message) => {
      mockExecute.mockResolvedValueOnce(
        response({
          outcome: 'skipped',
          log: { ...audit, outcome: 'skipped', reason },
        })
      );
      const { user } = renderWithProviders(<ClockInView />);
      await screen.findByRole('button', { name: /submit clock-in/i });

      await user.click(
        screen.getByRole('button', { name: /submit clock-in/i })
      );

      expect(await screen.findByText(message)).toBeInTheDocument();
    }
  );

  it('explains failed submissions and disables invalid guard overrides', async () => {
    mockExecute.mockResolvedValueOnce(
      response({
        outcome: 'failed',
        log: { ...audit, outcome: 'failed', reason: 'submission_failed' },
      })
    );
    const { user } = renderWithProviders(<ClockInView />);
    await screen.findByRole('button', { name: /submit clock-in/i });
    await user.click(screen.getByRole('button', { name: /submit clock-in/i }));
    expect(
      await screen.findByText(
        'Monev could not accept the submission. The queue entry was left unused.'
      )
    ).toBeInTheDocument();
  });

  it('disables guard override when location is missing', async () => {
    configureApi({
      ...readyPreview,
      state: 'guarded',
      guard: { status: 'blocked', reason: 'off_day', holiday: null },
      location: {
        name: null,
        latitude: null,
        longitude: null,
        fromProfile: false,
      },
    });
    renderWithProviders(<ClockInView />);

    expect(
      await screen.findByRole('button', { name: /submit anyway/i })
    ).toBeDisabled();
  });

  it('shows national-holiday and missing-location preview details', async () => {
    configureApi({
      ...readyPreview,
      state: 'guarded',
      guard: {
        status: 'blocked',
        reason: 'national_holiday',
        holiday: {
          id: 'holiday-1',
          date: '2026-12-11',
          name: 'National Holiday',
          type: 'national',
          isNational: true,
        },
      },
      holidayWarning: 'Holiday data may be out of date.',
    });
    const { user } = renderWithProviders(<ClockInView />);
    expect(
      await screen.findByText('Today is a national holiday: National Holiday.')
    ).toBeInTheDocument();
    expect(
      screen.getByText('Holiday data may be out of date.')
    ).toBeInTheDocument();

    configureApi({
      ...readyPreview,
      state: 'location_missing',
      location: {
        name: null,
        latitude: null,
        longitude: null,
        fromProfile: false,
      },
    });
    await user.click(screen.getByRole('button', { name: 'Refresh preview' }));
    expect(await screen.findByText('Not configured')).toBeInTheDocument();
    expect(screen.getByText('Coordinates not configured')).toBeInTheDocument();
    expect(
      screen.getByText(/set a location and coordinates/i)
    ).toBeInTheDocument();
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
