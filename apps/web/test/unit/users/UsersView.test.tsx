import { renderWithProviders, screen, waitFor } from '../../utils';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UsersView } from '@/modules/users';

const mockUsersGet = vi.fn();

vi.mock('@/lib/api', () => ({
  api: {
    users: {
      get: (...args: unknown[]) => mockUsersGet(...args),
    },
  },
}));

describe('UsersView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders loading state while fetching users', () => {
    mockUsersGet.mockReturnValue(new Promise(() => {}));

    renderWithProviders(<UsersView />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'User Management' })
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      /loading user directory/i
    );
  });

  it('renders user directory table with name, email, role badge, and creation date', async () => {
    mockUsersGet.mockResolvedValue({
      data: {
        data: [
          {
            id: 'u-1',
            name: 'Ada Lovelace',
            email: 'ada@example.com',
            role: 'admin',
            createdAt: '2026-01-15T00:00:00.000Z',
          },
          {
            id: 'u-2',
            name: 'Bob Builder',
            email: 'bob@example.com',
            role: 'user',
            createdAt: '2026-02-20T00:00:00.000Z',
          },
        ],
      },
      error: null,
    });

    renderWithProviders(<UsersView />);

    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByText('ada@example.com')).toBeInTheDocument();
    expect(screen.getByText('admin')).toBeInTheDocument();
    expect(screen.getByText('Bob Builder')).toBeInTheDocument();
    expect(screen.getByText('bob@example.com')).toBeInTheDocument();
    expect(screen.getByText('user')).toBeInTheDocument();
    expect(screen.getByText('2 accounts')).toBeInTheDocument();
  });

  it('renders empty state when directory returns zero users', async () => {
    mockUsersGet.mockResolvedValue({
      data: { data: [] },
      error: null,
    });

    renderWithProviders(<UsersView />);

    expect(await screen.findByText(/no users found/i)).toBeInTheDocument();
  });

  it('renders error state and allows retrying when fetch fails', async () => {
    const user = userEvent.setup();
    mockUsersGet
      .mockResolvedValueOnce({
        data: null,
        error: { message: 'forbidden' },
      })
      .mockResolvedValueOnce({
        data: {
          data: [
            {
              id: 'u-1',
              name: 'Ada Lovelace',
              email: 'ada@example.com',
              role: 'admin',
              createdAt: '2026-01-15T00:00:00.000Z',
            },
          ],
        },
        error: null,
      });

    renderWithProviders(<UsersView />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/failed to load user directory/i);

    await user.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
    });
    expect(mockUsersGet).toHaveBeenCalledTimes(2);
  });

  it('handles singular account count, missing name/invalid date fallbacks, and rejected requests', async () => {
    const user = userEvent.setup();
    mockUsersGet
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({
        data: { unexpected: true },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          data: [
            {
              id: 'u-1',
              email: 'noname@example.com',
              role: 'user',
              createdAt: 'not-a-date',
            },
          ],
        },
        error: null,
      });

    renderWithProviders(<UsersView />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Network error');

    await user.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /failed to load user directory/i
    );

    await user.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText('noname@example.com')).toBeInTheDocument();
    expect(screen.getByText('1 account')).toBeInTheDocument();
    expect(screen.getAllByText('N/A')).toHaveLength(2);
  });
});
