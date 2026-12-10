import { renderWithProviders, screen, waitFor, within } from '../../utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import type { LogRotationEntry } from '@repo/contracts';
import { LogRotationView } from '@/modules/log-rotation';

const mockGet = vi.fn();
const mockPost = vi.fn();
const mockPatch = vi.fn();
const mockDelete = vi.fn();

vi.mock('@/lib/api', () => ({
  api: {
    'log-rotations': new Proxy(
      {
        get: (...a: unknown[]) => mockGet(...a),
        post: (...a: unknown[]) => mockPost(...a),
      },
      {
        get(target, prop) {
          if (prop === 'get' || prop === 'post') return target[prop];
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

    const queued = await screen.findByRole('region', {
      name: 'Queued (Unused)',
    });
    const items = within(queued).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[0]!).getByText('#1 Next')).toBeInTheDocument();
    expect(within(items[0]!).getByText('First queued')).toBeInTheDocument();
    expect(within(items[1]!).getByText('#2')).toBeInTheDocument();

    const used = screen.getByRole('region', { name: 'Used' });
    expect(within(used).getByText('Already used')).toBeInTheDocument();
    expect(within(used).getByText(/Used Feb/)).toBeInTheDocument();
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
    await user.click(screen.getByRole('button', { name: 'Add to Queue' }));
    expect(
      await screen.findByText('Activity log is required.')
    ).toBeInTheDocument();
    expect(mockPost).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Activity log'), '  did stuff ');
    await user.type(screen.getByLabelText('Lesson learned'), 'learned');
    await user.type(screen.getByLabelText('Obstacles'), 'none');
    await user.click(screen.getByRole('button', { name: 'Add to Queue' }));

    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith({
        activityLog: 'did stuff',
        lessonLearned: 'learned',
        obstacles: 'none',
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
    await user.type(field, 'Changed');
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() =>
      expect(mockPatch).toHaveBeenCalledWith('q1', {
        activityLog: 'Changed',
        lessonLearned: 'Lesson one',
        obstacles: 'Obstacle one',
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

  it('shows empty states when there are no queued or used entries', async () => {
    mockGet.mockResolvedValueOnce({ data: { data: [] }, error: null });
    renderWithProviders(<LogRotationView />);
    expect(
      await screen.findByText('No queued entries. Add one to get started.')
    ).toBeInTheDocument();
    expect(screen.getByText('No used entries yet.')).toBeInTheDocument();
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
    await user.type(screen.getByLabelText('Activity log'), 'act');
    await user.type(screen.getByLabelText('Lesson learned'), 'les');
    await user.type(screen.getByLabelText('Obstacles'), 'obs');
    await user.click(screen.getByRole('button', { name: 'Add to Queue' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Server rejected entry'
    );
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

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
      within(queued).getByRole('button', { name: 'Reorder First queued' })
    ).toBeInTheDocument();
    expect(
      within(queued).getByRole('button', { name: 'Reorder Second queued' })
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
      name: 'Reorder First queued',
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
      name: 'Reorder First queued',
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
      name: 'Reorder First queued',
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
      name: 'Reorder Second queued',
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
});
