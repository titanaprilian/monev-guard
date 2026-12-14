import {
  fireEvent,
  renderWithProviders,
  screen,
  waitFor,
  within,
} from '../../utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import {
  MAX_LOG_ROTATION_BULK_ENTRIES,
  MIN_LOG_ROTATION_FIELD_LENGTH,
  type LogRotationEntry,
} from '@repo/contracts';
import { LogRotationView } from '@/modules/log-rotation';

const MIN = MIN_LOG_ROTATION_FIELD_LENGTH;
const long = (label: string) => `${label} ${'x'.repeat(MIN)}`;

const mockGet = vi.fn();
const mockPost = vi.fn();
const mockPatch = vi.fn();
const mockDelete = vi.fn();
const mockBulkPost = vi.fn();

vi.mock('@/lib/api', () => ({
  api: {
    'log-rotations': new Proxy(
      {
        get: (...a: unknown[]) => mockGet(...a),
        post: (...a: unknown[]) => mockPost(...a),
        bulk: { post: (...a: unknown[]) => mockBulkPost(...a) },
      },
      {
        get(target, prop) {
          if (prop === 'get' || prop === 'post' || prop === 'bulk') {
            return target[prop];
          }
          return {
            patch: (body: unknown) => mockPatch(String(prop), body),
            delete: () => mockDelete(String(prop)),
          };
        },
      }
    ),
  },
}));

vi.mock('sonner', async () => {
  const actual = await vi.importActual<typeof import('sonner')>('sonner');
  return {
    ...actual,
    toast: { ...actual.toast, success: vi.fn(), error: vi.fn() },
  };
});

function entry(over: Partial<LogRotationEntry>): LogRotationEntry {
  return {
    id: 'e1',
    activityLog: 'Activity one',
    lessonLearned: 'Lesson one',
    obstacles: 'Obstacle one',
    position: 1,
    used: false,
    usedAt: null,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
    ...over,
  };
}

const ENTRIES = [
  entry({ id: 'q2', activityLog: 'Second queued', position: 3 }),
  entry({ id: 'q1', activityLog: 'First queued', position: 2 }),
  entry({
    id: 'u1',
    activityLog: 'Already used',
    position: 1,
    used: true,
    usedAt: new Date('2026-02-02T10:00:00Z'),
  }),
];

describe('LogRotationView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGet.mockResolvedValue({ data: { data: ENTRIES }, error: null });
  });

  it('splits queued and used sections with queue ordering', async () => {
    renderWithProviders(<LogRotationView />);

    expect(
      screen.getByText(/auto-absen takes the #1 next queued entry/i)
    ).toBeInTheDocument();

    const queued = await screen.findByRole('region', {
      name: 'Queued (Unused)',
    });
    const items = within(queued).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[0]!).getByText('#1 Next')).toBeInTheDocument();
    expect(within(items[0]!).getByText('#1 Next')).toHaveClass(
      'rounded-full',
      'bg-primary',
      'shadow-primary'
    );
    expect(items[0]).toHaveClass('rounded-sheet', 'shadow-sheet');
    expect(within(items[0]!).getByText('First queued')).toBeInTheDocument();
    expect(within(items[1]!).getByText('#2')).toBeInTheDocument();
    expect(within(items[1]!).getByText('#2')).not.toHaveClass('bg-primary');

    const used = screen.getByRole('region', { name: 'Used' });
    expect(within(used).getAllByRole('listitem')[0]).not.toHaveClass(
      'rounded-sheet'
    );
    expect(within(used).getByText('Already used')).toBeInTheDocument();
    expect(within(used).getByText(/Used Feb/)).toBeInTheDocument();
  });

  it('shows used entries compact by default with actions on their own row', async () => {
    renderWithProviders(<LogRotationView />);
    const used = await screen.findByRole('region', { name: 'Used' });

    expect(within(used).getByText(/Used Feb/)).toBeInTheDocument();

    const preview = within(used).getByText('Already used');
    expect(preview).toHaveClass('line-clamp-2');

    const details = within(used).getByRole('button', { name: 'Details' });
    expect(details).toHaveAttribute('aria-expanded', 'false');
    expect(details.getAttribute('aria-controls')).toContain('u1');

    expect(within(used).queryByText(/Lesson one/)).toBeNull();
    expect(within(used).queryByText(/Obstacle one/)).toBeNull();

    const reset = within(used).getByRole('button', {
      name: 'Reset to Queue',
    });
    expect(
      within(used).getByRole('button', { name: 'Edit' })
    ).toBeInTheDocument();
    expect(
      within(used).getByRole('button', { name: 'Delete' })
    ).toBeInTheDocument();

    expect(preview.contains(reset)).toBe(false);
    expect(preview.parentElement).not.toContainElement(reset);
  });

  it('expands and collapses used entry details', async () => {
    const { user } = renderWithProviders(<LogRotationView />);
    const used = await screen.findByRole('region', { name: 'Used' });

    await user.click(within(used).getByRole('button', { name: 'Details' }));

    const hide = within(used).getByRole('button', {
      name: 'Hide details',
    });
    expect(hide).toHaveAttribute('aria-expanded', 'true');
    const controls = hide.getAttribute('aria-controls');
    expect(controls).toBeTruthy();
    expect(document.getElementById(controls!)).toBeInTheDocument();
    expect(document.getElementById(controls!)!.textContent).toContain(
      'Already used'
    );
    expect(within(used).getByText(/Lesson one/)).toBeInTheDocument();
    expect(within(used).getByText(/Obstacle one/)).toBeInTheDocument();
    expect(within(used).getByText('Already used')).not.toHaveClass(
      'line-clamp-2'
    );

    await user.click(hide);

    expect(
      within(used).getByRole('button', { name: 'Details' })
    ).toHaveAttribute('aria-expanded', 'false');
    expect(within(used).queryByText(/Lesson one/)).toBeNull();
    expect(within(used).queryByText(/Obstacle one/)).toBeNull();
    expect(within(used).getByText('Already used')).toHaveClass('line-clamp-2');
  });

  it('keeps queued entries fully expanded without a details toggle', async () => {
    renderWithProviders(<LogRotationView />);
    const queued = await screen.findByRole('region', {
      name: 'Queued (Unused)',
    });

    expect(
      within(queued).queryByRole('button', { name: 'Details' })
    ).toBeNull();
    expect(
      within(queued).queryByRole('button', { name: 'Hide details' })
    ).toBeNull();
    expect(within(queued).getAllByText(/Lesson one/).length).toBeGreaterThan(0);
    expect(within(queued).getAllByText(/Obstacle one/).length).toBeGreaterThan(
      0
    );
  });

  it('edits a used entry from the used region', async () => {
    const { user } = renderWithProviders(<LogRotationView />);
    const used = await screen.findByRole('region', { name: 'Used' });

    await user.click(within(used).getByRole('button', { name: 'Edit' }));

    expect(screen.getByLabelText('Activity log')).toHaveValue('Already used');
  });

  it('deletes a used entry from the used region after confirmation', async () => {
    mockDelete.mockResolvedValue({ data: { data: {} }, error: null });
    const { user } = renderWithProviders(<LogRotationView />);
    const used = await screen.findByRole('region', { name: 'Used' });

    await user.click(within(used).getByRole('button', { name: 'Delete' }));
    expect(mockDelete).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Delete Entry' }));

    await waitFor(() => expect(mockDelete).toHaveBeenCalledWith('u1'));
  });

  it('resets a used entry to the queue', async () => {
    mockPatch.mockResolvedValue({ data: { data: {} }, error: null });
    const { user } = renderWithProviders(<LogRotationView />);

    await user.click(
      await screen.findByRole('button', { name: 'Reset to Queue' })
    );

    await waitFor(() =>
      expect(mockPatch).toHaveBeenCalledWith('u1', { used: false })
    );
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(2));
  });

  it('validates and creates an entry from the add dialog', async () => {
    mockPost.mockResolvedValue({ data: { data: {} }, error: null });
    const { user } = renderWithProviders(<LogRotationView />);
    await screen.findByRole('region', { name: 'Queued (Unused)' });

    await user.click(screen.getByRole('button', { name: 'Add Entry' }));
    expect(screen.getByLabelText('Activity log')).toHaveClass('shadow-sm');
    await user.click(screen.getByRole('button', { name: 'Add to Queue' }));
    expect(
      await screen.findByText('Activity log is required.')
    ).toBeInTheDocument();
    expect(mockPost).not.toHaveBeenCalled();

    const activity = long('did stuff');
    const lesson = long('learned');
    const obstacles = long('none');
    await user.type(screen.getByLabelText('Activity log'), `  ${activity}  `);
    await user.type(screen.getByLabelText('Lesson learned'), ` ${lesson} `);
    await user.type(screen.getByLabelText('Obstacles'), `  ${obstacles}  `);
    await user.click(screen.getByRole('button', { name: 'Add to Queue' }));

    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith({
        activityLog: `  ${activity}  `,
        lessonLearned: ` ${lesson} `,
        obstacles: `  ${obstacles}  `,
      })
    );
  });

  it('shows a live counter including spaces and rejects fields under 100 characters', async () => {
    mockPost.mockResolvedValue({ data: { data: {} }, error: null });
    const { user } = renderWithProviders(<LogRotationView />);
    await screen.findByRole('region', { name: 'Queued (Unused)' });

    await user.click(screen.getByRole('button', { name: 'Add Entry' }));
    expect(screen.getAllByText(`0 / ${MIN} min`)).toHaveLength(3);

    const activity = screen.getByLabelText('Activity log');
    await user.type(activity, `${'a'.repeat(40)}   `);
    const activityCounter = screen.getByText(`43 / ${MIN} min`);
    expect(activityCounter).toBeInTheDocument();
    expect(activityCounter).not.toHaveAttribute('aria-live');
    expect(activityCounter).toHaveClass('text-muted');

    await user.type(screen.getByLabelText('Lesson learned'), 'short');
    await user.type(screen.getByLabelText('Obstacles'), 'short');
    await user.click(screen.getByRole('button', { name: 'Add to Queue' }));

    expect(
      await screen.findByText(
        `Activity log must be at least ${MIN} characters.`
      )
    ).toBeInTheDocument();
    expect(activityCounter).toHaveClass('text-[var(--error)]');
    expect(
      screen.getByText(`Lesson learned must be at least ${MIN} characters.`)
    ).toBeInTheDocument();
    expect(
      screen.getByText(`Obstacles must be at least ${MIN} characters.`)
    ).toBeInTheDocument();
    expect(mockPost).not.toHaveBeenCalled();

    const validActivity = long('activity');
    await user.clear(activity);
    await user.type(activity, validActivity);
    expect(
      screen.getByText(`${validActivity.length} / ${MIN} min`)
    ).toBeInTheDocument();
    const lesson = screen.getByLabelText('Lesson learned');
    await user.clear(lesson);
    await user.type(lesson, long('lesson'));
    const obstacles = screen.getByLabelText('Obstacles');
    await user.clear(obstacles);
    await user.type(obstacles, long('obstacles'));
    await user.click(screen.getByRole('button', { name: 'Add to Queue' }));

    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith({
        activityLog: validActivity,
        lessonLearned: long('lesson'),
        obstacles: long('obstacles'),
      })
    );
  });

  it('edits an entry with prefilled values', async () => {
    mockPatch.mockResolvedValue({ data: { data: {} }, error: null });
    const { user } = renderWithProviders(<LogRotationView />);
    const queued = await screen.findByRole('region', {
      name: 'Queued (Unused)',
    });

    await user.click(
      within(queued).getAllByRole('button', { name: 'Edit' })[0]!
    );
    const field = screen.getByLabelText('Activity log');
    expect(field).toHaveValue('First queued');
    await user.clear(field);
    await user.type(field, long('Changed'));
    const lesson = screen.getByLabelText('Lesson learned');
    await user.clear(lesson);
    await user.type(lesson, long('Lesson one'));
    const obstacles = screen.getByLabelText('Obstacles');
    await user.clear(obstacles);
    await user.type(obstacles, long('Obstacle one'));
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() =>
      expect(mockPatch).toHaveBeenCalledWith('q1', {
        activityLog: long('Changed'),
        lessonLearned: long('Lesson one'),
        obstacles: long('Obstacle one'),
      })
    );
  });

  it('deletes only after confirmation', async () => {
    mockDelete.mockResolvedValue({ data: { data: {} }, error: null });
    const { user } = renderWithProviders(<LogRotationView />);
    const queued = await screen.findByRole('region', {
      name: 'Queued (Unused)',
    });

    await user.click(
      within(queued).getAllByRole('button', { name: 'Delete' })[0]!
    );
    expect(mockDelete).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Delete Entry' }));

    await waitFor(() => expect(mockDelete).toHaveBeenCalledWith('q1'));
  });

  it('shows an error with retry when loading fails', async () => {
    mockGet.mockResolvedValueOnce({ data: null, error: { status: 500 } });
    renderWithProviders(<LogRotationView />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Failed to load log rotation queue.'
    );
  });

  it('shows empty states and runway warning when there are no queued or used entries', async () => {
    mockGet.mockResolvedValueOnce({ data: { data: [] }, error: null });
    renderWithProviders(<LogRotationView />);
    expect(
      await screen.findByText('Queue runway is empty')
    ).toBeInTheDocument();
    expect(
      screen.getByText('No queued entries. Add one to get started.')
    ).toBeInTheDocument();
    expect(screen.getByText('No used entries yet.')).toBeInTheDocument();
  });

  it('guards dirty form dismissal in EntryFormDialog', async () => {
    const { user } = renderWithProviders(<LogRotationView />);
    await screen.findByRole('region', { name: 'Queued (Unused)' });

    await user.click(screen.getByRole('button', { name: 'Add Entry' }));
    const activityField = screen.getByLabelText('Activity log');
    await user.type(activityField, 'Draft text in progress');

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(
      await screen.findByText('Discard unsaved changes?')
    ).toBeInTheDocument();
    expect(activityField).toHaveValue('Draft text in progress');

    await user.click(screen.getByRole('button', { name: 'Keep Editing' }));
    expect(
      screen.queryByText('Discard unsaved changes?')
    ).not.toBeInTheDocument();
    expect(activityField).toHaveValue('Draft text in progress');

    await user.keyboard('{Escape}');
    expect(
      await screen.findByText('Discard unsaved changes?')
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Discard Changes' }));

    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'Add Entry' })
      ).not.toBeInTheDocument()
    );

    await user.click(screen.getByRole('button', { name: 'Add Entry' }));
    expect(screen.getByLabelText('Activity log')).toHaveValue('');
  });

  it('retries loading when Retry is clicked after an error', async () => {
    mockGet
      .mockResolvedValueOnce({ data: null, error: { status: 500 } })
      .mockResolvedValueOnce({ data: { data: ENTRIES }, error: null });
    const { user } = renderWithProviders(<LogRotationView />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Failed to load log rotation queue.'
    );
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(
      await screen.findByRole('region', { name: 'Queued (Unused)' })
    ).toBeInTheDocument();
  });

  it('shows server errors in add and delete dialogs on API failure', async () => {
    mockPost.mockResolvedValueOnce({
      data: null,
      error: { value: { error: { message: 'Server rejected entry' } } },
    });
    mockDelete.mockResolvedValueOnce({
      data: null,
      error: { value: { error: { message: 'Cannot delete entry' } } },
    });
    const { user } = renderWithProviders(<LogRotationView />);
    const queued = await screen.findByRole('region', {
      name: 'Queued (Unused)',
    });

    await user.click(screen.getByRole('button', { name: 'Add Entry' }));
    await user.type(screen.getByLabelText('Activity log'), long('act'));
    await user.type(screen.getByLabelText('Lesson learned'), long('les'));
    await user.type(screen.getByLabelText('Obstacles'), long('obs'));
    await user.click(screen.getByRole('button', { name: 'Add to Queue' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Server rejected entry'
    );
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'Discard Changes' }));

    await user.click(
      within(queued).getAllByRole('button', { name: 'Delete' })[0]!
    );
    await user.click(screen.getByRole('button', { name: 'Delete Entry' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cannot delete entry'
    );
  });

  it('handles reset-to-queue and thrown errors gracefully', async () => {
    mockPatch
      .mockResolvedValueOnce({ data: null, error: { status: 500 } })
      .mockRejectedValueOnce(new Error('Network down'));
    const { user } = renderWithProviders(<LogRotationView />);
    await user.click(
      await screen.findByRole('button', { name: 'Reset to Queue' })
    );
    await user.click(screen.getByRole('button', { name: 'Reset to Queue' }));
    expect(mockPatch).toHaveBeenCalledTimes(2);
  });

  it('shows thrown load error and edit server error', async () => {
    mockGet.mockRejectedValueOnce(new Error('Load failed'));
    const { user, unmount } = renderWithProviders(<LogRotationView />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Load failed');
    unmount();

    mockGet.mockResolvedValueOnce({ data: { data: ENTRIES }, error: null });
    mockPatch.mockResolvedValueOnce({
      data: null,
      error: { value: { error: { message: 'Edit rejected' } } },
    });
    renderWithProviders(<LogRotationView />);
    const queued = await screen.findByRole('region', {
      name: 'Queued (Unused)',
    });
    await user.click(
      within(queued).getAllByRole('button', { name: 'Edit' })[0]!
    );
    for (const [label, value] of [
      ['Activity log', long('Edited activity')],
      ['Lesson learned', long('Edited lesson')],
      ['Obstacles', long('Edited obstacles')],
    ] as const) {
      const input = screen.getByLabelText(label);
      await user.clear(input);
      await user.type(input, value);
    }
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Edit rejected');
  });

  it('renders drag handles only for queued entries, not used entries', async () => {
    renderWithProviders(<LogRotationView />);
    const queued = await screen.findByRole('region', {
      name: 'Queued (Unused)',
    });
    const used = screen.getByRole('region', { name: 'Used' });

    expect(
      within(queued).getByRole('button', { name: 'Reorder #1 Next entry' })
    ).toBeInTheDocument();
    expect(
      within(queued).getByRole('button', { name: 'Reorder #2 entry' })
    ).toBeInTheDocument();
    expect(
      within(used).queryByRole('button', { name: /^Reorder / })
    ).toBeNull();
  });

  it('reorders queued entries via keyboard, updates labels optimistically, and persists via PATCH /log-rotations/reorder', async () => {
    let resolvePatch!: (value: unknown) => void;
    mockPatch.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePatch = resolve;
        })
    );

    const { user } = renderWithProviders(<LogRotationView />);
    const queued = await screen.findByRole('region', {
      name: 'Queued (Unused)',
    });
    within(queued)
      .getAllByRole('listitem')
      .forEach((item, idx) => {
        vi.spyOn(item, 'getBoundingClientRect').mockReturnValue({
          x: 0,
          y: idx * 80,
          top: idx * 80,
          bottom: (idx + 1) * 80,
          left: 0,
          right: 400,
          width: 400,
          height: 80,
          toJSON: () => ({}),
        });
      });
    const handle = within(queued).getByRole('button', {
      name: 'Reorder #1 Next entry',
    });

    handle.focus();
    await user.keyboard(' ');
    await user.keyboard('{ArrowDown}');
    await user.keyboard(' ');

    await waitFor(() =>
      expect(mockPatch).toHaveBeenCalledWith('reorder', {
        entryIds: ['q2', 'q1'],
      })
    );

    const itemsOptimistic = within(queued).getAllByRole('listitem');
    expect(
      within(itemsOptimistic[0]!).getByText('#1 Next')
    ).toBeInTheDocument();
    expect(
      within(itemsOptimistic[0]!).getByText('Second queued')
    ).toBeInTheDocument();
    expect(within(itemsOptimistic[1]!).getByText('#2')).toBeInTheDocument();
    expect(
      within(itemsOptimistic[1]!).getByText('First queued')
    ).toBeInTheDocument();

    resolvePatch({ data: { data: null }, error: null });
  });

  it('rolls back order and shows an error toast when reorder fails', async () => {
    mockPatch.mockResolvedValueOnce({
      data: null,
      error: { value: { error: { message: 'Reorder failed on server' } } },
    });

    const { user } = renderWithProviders(<LogRotationView />);
    const queued = await screen.findByRole('region', {
      name: 'Queued (Unused)',
    });
    within(queued)
      .getAllByRole('listitem')
      .forEach((item, idx) => {
        vi.spyOn(item, 'getBoundingClientRect').mockReturnValue({
          x: 0,
          y: idx * 80,
          top: idx * 80,
          bottom: (idx + 1) * 80,
          left: 0,
          right: 400,
          width: 400,
          height: 80,
          toJSON: () => ({}),
        });
      });
    const handle = within(queued).getByRole('button', {
      name: 'Reorder #1 Next entry',
    });

    handle.focus();
    await user.keyboard(' ');
    await user.keyboard('{ArrowDown}');
    await user.keyboard(' ');

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Reorder failed on server')
    );

    const itemsRolledBack = within(queued).getAllByRole('listitem');
    expect(
      within(itemsRolledBack[0]!).getByText('First queued')
    ).toBeInTheDocument();
    expect(
      within(itemsRolledBack[1]!).getByText('Second queued')
    ).toBeInTheDocument();
  });

  it('syncs server entries on reorder success and rolls back on thrown error', async () => {
    const reordered = [
      { ...ENTRIES[0]!, position: 1 },
      { ...ENTRIES[1]!, position: 2 },
      ENTRIES[2]!,
    ];
    mockPatch
      .mockResolvedValueOnce({ data: { data: reordered }, error: null })
      .mockRejectedValueOnce(new Error('Network down'))
      .mockRejectedValueOnce('unexpected');

    const { user } = renderWithProviders(<LogRotationView />);
    const queued = await screen.findByRole('region', {
      name: 'Queued (Unused)',
    });
    within(queued)
      .getAllByRole('listitem')
      .forEach((item, idx) => {
        vi.spyOn(item, 'getBoundingClientRect').mockReturnValue({
          x: 0,
          y: idx * 80,
          top: idx * 80,
          bottom: (idx + 1) * 80,
          left: 0,
          right: 400,
          width: 400,
          height: 80,
          toJSON: () => ({}),
        });
      });

    const handle1 = within(queued).getByRole('button', {
      name: 'Reorder #1 Next entry',
    });
    handle1.focus();
    await user.keyboard(' ');
    await user.keyboard('{ArrowDown}');
    await user.keyboard(' ');

    await waitFor(() =>
      expect(mockPatch).toHaveBeenCalledWith('reorder', {
        entryIds: ['q2', 'q1'],
      })
    );

    within(queued)
      .getAllByRole('listitem')
      .forEach((item, idx) => {
        vi.spyOn(item, 'getBoundingClientRect').mockReturnValue({
          x: 0,
          y: idx * 80,
          top: idx * 80,
          bottom: (idx + 1) * 80,
          left: 0,
          right: 400,
          width: 400,
          height: 80,
          toJSON: () => ({}),
        });
      });

    const handle2 = within(queued).getByRole('button', {
      name: 'Reorder #1 Next entry',
    });
    handle2.focus();
    await user.keyboard(' ');
    await user.keyboard('{ArrowDown}');
    await user.keyboard(' ');

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Network down')
    );

    // Dropping without moving does not call reorder
    handle1.focus();
    await user.keyboard(' ');
    await user.keyboard(' ');
    expect(mockPatch).toHaveBeenCalledTimes(2);

    // Non-Error rejection falls back to default message
    handle2.focus();
    await user.keyboard(' ');
    await user.keyboard('{ArrowDown}');
    await user.keyboard(' ');
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Failed to reorder queue.')
    );
  });

  const openImport = async (
    user: ReturnType<typeof renderWithProviders>['user']
  ) => {
    await screen.findByRole('region', { name: 'Queued (Unused)' });
    await user.click(screen.getByRole('button', { name: 'Import JSON' }));
    return screen.getByLabelText('JSON entries');
  };

  it('opens the import dialog from the header', async () => {
    const { user } = renderWithProviders(<LogRotationView />);
    const textarea = await openImport(user);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(textarea).toHaveValue('');
  });

  it('reports invalid JSON without calling the API', async () => {
    const { user } = renderWithProviders(<LogRotationView />);
    const textarea = await openImport(user);
    fireEvent.change(textarea, { target: { value: '{ not json' } });

    await user.click(screen.getByRole('button', { name: 'Import Entries' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Invalid JSON: could not parse the pasted text.'
    );
    expect(mockBulkPost).not.toHaveBeenCalled();
  });

  it('reports which entry is invalid without calling the API', async () => {
    const { user } = renderWithProviders(<LogRotationView />);
    const textarea = await openImport(user);
    fireEvent.change(textarea, {
      target: {
        value: JSON.stringify([
          {
            activityLog: long('Valid'),
            lessonLearned: long('Valid'),
            obstacles: long('Valid'),
          },
          {
            activityLog: '   ',
            lessonLearned: long('Valid'),
            obstacles: long('Valid'),
          },
        ]),
      },
    });

    await user.click(screen.getByRole('button', { name: 'Import Entries' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Entry 2: activityLog is required.'
    );
    expect(mockBulkPost).not.toHaveBeenCalled();
  });

  it('reports a per-entry field under the minimum without calling the API', async () => {
    const { user } = renderWithProviders(<LogRotationView />);
    const textarea = await openImport(user);
    fireEvent.change(textarea, {
      target: {
        value: JSON.stringify([
          {
            activityLog: long('Valid'),
            lessonLearned: 'a'.repeat(MIN - 1),
            obstacles: long('Valid'),
          },
        ]),
      },
    });

    await user.click(screen.getByRole('button', { name: 'Import Entries' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      `Entry 1: lessonLearned must be at least ${MIN} characters.`
    );
    expect(mockBulkPost).not.toHaveBeenCalled();
  });

  it('rejects non-array and empty JSON payloads', async () => {
    const { user } = renderWithProviders(<LogRotationView />);
    const textarea = await openImport(user);

    fireEvent.change(textarea, { target: { value: '{"activityLog":"A"}' } });
    await user.click(screen.getByRole('button', { name: 'Import Entries' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Invalid JSON: expected an array of entries.'
    );

    fireEvent.change(textarea, { target: { value: '[]' } });
    await user.click(screen.getByRole('button', { name: 'Import Entries' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'At least one entry is required.'
    );
    expect(mockBulkPost).not.toHaveBeenCalled();
  });

  it('reports every missing required field and non-string values', async () => {
    const { user } = renderWithProviders(<LogRotationView />);
    const textarea = await openImport(user);
    const submit = () =>
      user.click(screen.getByRole('button', { name: 'Import Entries' }));

    fireEvent.change(textarea, {
      target: {
        value: JSON.stringify([
          { activityLog: long('A'), obstacles: long('C') },
        ]),
      },
    });
    await submit();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Entry 1: lessonLearned is required.'
    );

    fireEvent.change(textarea, {
      target: {
        value: JSON.stringify([
          { activityLog: long('A'), lessonLearned: long('B') },
        ]),
      },
    });
    await submit();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Entry 1: obstacles is required.'
    );

    fireEvent.change(textarea, { target: { value: '[null]' } });
    await submit();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Entry 1: activityLog is required.'
    );

    fireEvent.change(textarea, {
      target: {
        value: JSON.stringify([
          {
            activityLog: 7,
            lessonLearned: long('B'),
            obstacles: long('C'),
          },
        ]),
      },
    });
    await submit();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Entry 1: activityLog is required.'
    );
    expect(mockBulkPost).not.toHaveBeenCalled();
  });

  it('falls back to the parsed count when the response omits entries', async () => {
    mockBulkPost.mockResolvedValueOnce({ data: {}, error: null });
    const { user } = renderWithProviders(<LogRotationView />);
    const textarea = await openImport(user);
    fireEvent.change(textarea, {
      target: {
        value: JSON.stringify([
          {
            activityLog: long('A'),
            lessonLearned: long('B'),
            obstacles: long('C'),
          },
        ]),
      },
    });

    await user.click(screen.getByRole('button', { name: 'Import Entries' }));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Imported 1 entry.')
    );
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(2));
  });

  it('shows thrown and missing-response import errors', async () => {
    mockBulkPost
      .mockRejectedValueOnce(new Error('Network down'))
      .mockRejectedValueOnce('not an error')
      .mockResolvedValueOnce(undefined);
    const { user } = renderWithProviders(<LogRotationView />);
    const textarea = await openImport(user);
    fireEvent.change(textarea, {
      target: {
        value: JSON.stringify([
          {
            activityLog: long('A'),
            lessonLearned: long('B'),
            obstacles: long('C'),
          },
        ]),
      },
    });
    const submit = () =>
      user.click(screen.getByRole('button', { name: 'Import Entries' }));

    await submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Network down');

    await submit();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Failed to import entries.'
    );

    await submit();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Failed to import entries.'
    );
    expect(mockGet).toHaveBeenCalledTimes(1);
  });

  it('rejects a batch over the shared cap without calling the API', async () => {
    const { user } = renderWithProviders(<LogRotationView />);
    const textarea = await openImport(user);
    fireEvent.change(textarea, {
      target: {
        value: JSON.stringify(
          Array.from({ length: MAX_LOG_ROTATION_BULK_ENTRIES + 1 }, () => ({
            activityLog: 'A',
            lessonLearned: 'B',
            obstacles: 'C',
          }))
        ),
      },
    });

    await user.click(screen.getByRole('button', { name: 'Import Entries' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      `Import at most ${MAX_LOG_ROTATION_BULK_ENTRIES} entries at a time.`
    );
    expect(mockBulkPost).not.toHaveBeenCalled();
  });

  it('imports mixed snake_case and camelCase entries and reloads the queue', async () => {
    mockBulkPost.mockResolvedValueOnce({
      data: { data: [{ id: 'new-1' }, { id: 'new-2' }] },
      error: null,
    });
    const { user } = renderWithProviders(<LogRotationView />);
    const textarea = await openImport(user);
    fireEvent.change(textarea, {
      target: {
        value: JSON.stringify([
          {
            activity_log: `  ${long('Snake activity')} `,
            lesson_learned: ` ${long('Snake lesson')} `,
            obstacles: ` ${long('Snake obstacles')} `,
          },
          {
            activityLog: long('Camel activity'),
            lessonLearned: long('Camel lesson'),
            obstacles: long('Camel obstacles'),
          },
        ]),
      },
    });

    await user.click(screen.getByRole('button', { name: 'Import Entries' }));

    await waitFor(() =>
      expect(mockBulkPost).toHaveBeenCalledWith({
        entries: [
          {
            activityLog: `  ${long('Snake activity')} `,
            lessonLearned: ` ${long('Snake lesson')} `,
            obstacles: ` ${long('Snake obstacles')} `,
          },
          {
            activityLog: long('Camel activity'),
            lessonLearned: long('Camel lesson'),
            obstacles: long('Camel obstacles'),
          },
        ],
      })
    );
    expect(toast.success).toHaveBeenCalledWith('Imported 2 entries.');
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(2));
  });

  it('shows the server error and does not reload on import failure', async () => {
    mockBulkPost.mockResolvedValueOnce({
      data: null,
      error: { value: { error: { message: 'Bulk import rejected' } } },
    });
    const { user } = renderWithProviders(<LogRotationView />);
    const textarea = await openImport(user);
    fireEvent.change(textarea, {
      target: {
        value: JSON.stringify([
          {
            activityLog: long('A'),
            lessonLearned: long('B'),
            obstacles: long('C'),
          },
        ]),
      },
    });

    await user.click(screen.getByRole('button', { name: 'Import Entries' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Bulk import rejected'
    );
    expect(mockGet).toHaveBeenCalledTimes(1);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('renders the Queue Runway summary card alongside queued and used sections', async () => {
    renderWithProviders(<LogRotationView />);

    const runway = await screen.findByRole('region', {
      name: /queue runway/i,
    });
    expect(runway).toHaveTextContent('2 entries');
    expect(runway).toHaveTextContent('1 entry');
    expect(runway).toHaveTextContent('First queued');
  });
});
