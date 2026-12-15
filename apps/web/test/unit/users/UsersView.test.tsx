import { renderWithProviders, screen, waitFor } from '../../utils';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@repo/contracts';
import { UsersView } from '@/modules/users';

const mockUsersGet = vi.fn();
const mockUsersPost = vi.fn();
const mockUserPatch = vi.fn();
const mockUserPasswordPatch = vi.fn();
const mockUserDelete = vi.fn();
const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();
const mockCheckAuth = vi.fn();
let mockAuthUser: User | null = null;

vi.mock('@/modules/auth', () => ({
  useAuth: () => ({
    user: mockAuthUser,
    checkAuth: mockCheckAuth,
  }),
}));

vi.mock('@/lib/api', () => ({
  api: {
    users: new Proxy(
      {
        get: (...args: unknown[]) => mockUsersGet(...args),
        post: (...args: unknown[]) => mockUsersPost(...args),
      },
      {
        get(target, prop) {
          if (prop === 'get' || prop === 'post') {
            return target[prop];
          }
          return {
            patch: (body: unknown) => mockUserPatch(String(prop), body),
            delete: () => mockUserDelete(String(prop)),
            password: {
              patch: (body: unknown) =>
                mockUserPasswordPatch(String(prop), body),
            },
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
    toast: {
      ...actual.toast,
      success: (...args: unknown[]) => mockToastSuccess(...args),
      error: (...args: unknown[]) => mockToastError(...args),
    },
  };
});

describe('UsersView', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockAuthUser = null;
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
    expect(screen.getByText('admin')).toHaveClass(
      'rounded-full',
      'tabular-nums'
    );
    expect(screen.getByText('Bob Builder')).toBeInTheDocument();
    expect(screen.getByText('bob@example.com')).toBeInTheDocument();
    expect(screen.getByText('user')).toBeInTheDocument();
    expect(screen.getByText('user')).toHaveClass(
      'rounded-full',
      'tabular-nums'
    );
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

  it('validates add user form inline before submitting', async () => {
    const user = userEvent.setup();
    mockUsersGet.mockResolvedValue({
      data: { data: [] },
      error: null,
    });

    renderWithProviders(<UsersView />);
    await screen.findByText(/no users found/i);

    await user.click(screen.getByRole('button', { name: /add user/i }));
    expect(
      screen.getByRole('dialog', { name: /add user/i })
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /create user/i }));

    expect(await screen.findByText(/name is required/i)).toBeInTheDocument();
    expect(screen.getByText(/valid email is required/i)).toBeInTheDocument();
    expect(
      screen.getByText(/password must be at least 8 characters/i)
    ).toBeInTheDocument();
    expect(mockUsersPost).not.toHaveBeenCalled();
  });

  it('creates a user, closes dialog, shows toast, and refreshes directory', async () => {
    const user = userEvent.setup();
    mockUsersGet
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
            {
              id: 'u-2',
              name: 'Grace Hopper',
              email: 'grace@example.com',
              role: 'admin',
              createdAt: '2026-03-01T00:00:00.000Z',
            },
          ],
        },
        error: null,
      });

    mockUsersPost.mockResolvedValue({
      data: {
        data: {
          id: 'u-2',
          name: 'Grace Hopper',
          email: 'grace@example.com',
          role: 'admin',
          createdAt: '2026-03-01T00:00:00.000Z',
        },
      },
      error: null,
    });

    renderWithProviders(<UsersView />);
    await screen.findByText('Ada Lovelace');

    await user.click(screen.getByRole('button', { name: /add user/i }));

    await user.type(screen.getByLabelText(/name/i), 'Grace Hopper');
    await user.type(screen.getByLabelText(/email/i), 'grace@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'supersecret123');
    await user.click(screen.getByRole('combobox', { name: /role/i }));
    await user.click(await screen.findByRole('option', { name: 'admin' }));

    await user.click(screen.getByRole('button', { name: /create user/i }));

    await waitFor(() => {
      expect(mockUsersPost).toHaveBeenCalledWith({
        name: 'Grace Hopper',
        email: 'grace@example.com',
        password: 'supersecret123',
        role: 'admin',
      });
    });

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    expect(mockToastSuccess).toHaveBeenCalled();
    expect(await screen.findByText('Grace Hopper')).toBeInTheDocument();
    expect(mockUsersGet).toHaveBeenCalledTimes(2);
  });

  it('displays server error inline when duplicate email is rejected', async () => {
    const user = userEvent.setup();
    mockUsersGet.mockResolvedValue({
      data: { data: [] },
      error: null,
    });
    mockUsersPost.mockResolvedValue({
      data: null,
      error: {
        status: 409,
        value: {
          error: {
            code: 'EMAIL_ALREADY_EXISTS',
            message: 'email already exists',
          },
        },
      },
    });

    renderWithProviders(<UsersView />);
    await screen.findByText(/no users found/i);

    await user.click(screen.getByRole('button', { name: /add user/i }));
    await user.type(screen.getByLabelText(/name/i), 'Ada Lovelace');
    await user.type(screen.getByLabelText(/email/i), 'ada@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'password123');
    await user.click(screen.getByRole('button', { name: /create user/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/email already exists/i);
    expect(alert).toHaveClass('rounded-control');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('handles rejected post requests, fallback error messages, and cancel reset', async () => {
    const user = userEvent.setup();
    mockUsersGet.mockResolvedValue({
      data: { data: [] },
      error: null,
    });
    mockUsersPost
      .mockRejectedValueOnce(new Error('Post failed'))
      .mockResolvedValueOnce({
        data: null,
        error: { status: 500 },
      });

    renderWithProviders(<UsersView />);
    await screen.findByText(/no users found/i);

    await user.click(screen.getByRole('button', { name: /add user/i }));
    await user.type(screen.getByLabelText(/name/i), 'Ada Lovelace');
    await user.type(screen.getByLabelText(/email/i), 'ada@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'password123');
    await user.click(screen.getByRole('button', { name: /create user/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Post failed');

    await user.click(screen.getByRole('button', { name: /create user/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Failed to create user.'
    );

    await user.click(screen.getByRole('button', { name: /cancel/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('opens per-row Change Password dialog, validates password, and submits with success toast', async () => {
    const user = userEvent.setup();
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
    mockUserPasswordPatch.mockResolvedValue({
      data: { data: { success: true } },
      error: null,
    });

    renderWithProviders(<UsersView />);
    await screen.findByText('Bob Builder');

    const changeButtons = screen.getAllByRole('button', {
      name: /change password/i,
    });
    expect(changeButtons).toHaveLength(2);

    await user.click(changeButtons[1]!);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Bob Builder');
    expect(dialog).toHaveTextContent('bob@example.com');

    await user.type(screen.getByLabelText(/new password/i), 'short');
    await user.click(screen.getByRole('button', { name: /update password/i }));
    expect(
      await screen.findByText(/password must be at least 8 characters/i)
    ).toBeInTheDocument();
    expect(mockUserPasswordPatch).not.toHaveBeenCalled();

    const passwordInput = screen.getByLabelText(/new password/i);
    await user.clear(passwordInput);
    await user.type(passwordInput, 'new-secure-password');
    await user.click(screen.getByRole('button', { name: /update password/i }));

    await waitFor(() => {
      expect(mockUserPasswordPatch).toHaveBeenCalledWith('u-2', {
        password: 'new-secure-password',
      });
    });

    expect(mockToastSuccess).toHaveBeenCalledWith(
      'Password updated for bob@example.com.'
    );
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('shows error toast and alert when Change Password fails', async () => {
    const user = userEvent.setup();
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
        ],
      },
      error: null,
    });
    mockUserPasswordPatch.mockResolvedValue({
      data: null,
      error: {
        status: 404,
        value: {
          error: {
            code: 'USER_NOT_FOUND',
            message: 'user not found',
          },
        },
      },
    });

    renderWithProviders(<UsersView />);
    await screen.findByText('Ada Lovelace');

    await user.click(screen.getByRole('button', { name: /change password/i }));
    await user.type(
      screen.getByLabelText(/new password/i),
      'new-secure-password'
    );
    await user.click(screen.getByRole('button', { name: /update password/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /user not found/i
    );
    expect(mockToastError).toHaveBeenCalledWith('user not found');
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    mockUserPasswordPatch.mockRejectedValueOnce(new Error('Network down'));
    await user.click(screen.getByRole('button', { name: /update password/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Network down');
    expect(mockToastError).toHaveBeenCalledWith('Network down');

    await user.click(screen.getByRole('button', { name: /cancel/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('opens Edit User dialog prefilled, validates input, updates user, shows toast, and reloads directory', async () => {
    const user = userEvent.setup();
    const initialUsers = [
      {
        id: 'u-1',
        name: 'Ada Lovelace',
        email: 'ada@example.com',
        role: 'admin' as const,
        createdAt: '2026-01-15T00:00:00.000Z',
      },
      {
        id: 'u-2',
        name: 'Bob Builder',
        email: 'bob@example.com',
        role: 'user' as const,
        createdAt: '2026-02-20T00:00:00.000Z',
      },
    ];
    const updatedUsers = [
      initialUsers[0],
      {
        id: 'u-2',
        name: 'Robert Builder',
        email: 'robert@example.com',
        role: 'admin' as const,
        createdAt: '2026-02-20T00:00:00.000Z',
      },
    ];

    mockUsersGet
      .mockResolvedValueOnce({ data: { data: initialUsers }, error: null })
      .mockResolvedValueOnce({ data: { data: updatedUsers }, error: null });
    mockUserPatch.mockResolvedValue({
      data: { data: updatedUsers[1] },
      error: null,
    });

    renderWithProviders(<UsersView />);
    await screen.findByText('Bob Builder');

    const editButtons = screen.getAllByRole('button', { name: /^edit$/i });
    await user.click(editButtons[1]!);

    const nameInput = screen.getByLabelText(/^name$/i);
    const emailInput = screen.getByLabelText(/^email$/i);
    const roleSelect = screen.getByLabelText(/^role$/i);

    expect(nameInput).toHaveValue('Bob Builder');
    expect(emailInput).toHaveValue('bob@example.com');
    expect(roleSelect).toHaveTextContent('user');
    expect(roleSelect).not.toBeDisabled();

    await user.clear(nameInput);
    await user.click(screen.getByRole('button', { name: /save changes/i }));
    expect(await screen.findByText(/name is required/i)).toBeInTheDocument();
    expect(mockUserPatch).not.toHaveBeenCalled();

    await user.type(nameInput, 'Robert Builder');
    await user.clear(emailInput);
    await user.type(emailInput, 'robert@example.com');
    await user.click(roleSelect);
    await user.click(await screen.findByRole('option', { name: 'admin' }));
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(mockUserPatch).toHaveBeenCalledWith('u-2', {
        name: 'Robert Builder',
        email: 'robert@example.com',
        role: 'admin',
      });
    });

    expect(mockToastSuccess).toHaveBeenCalledWith(
      'User robert@example.com updated.'
    );
    expect(await screen.findByText('Robert Builder')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('displays server error alert when Edit User fails and keeps dialog open', async () => {
    const user = userEvent.setup();
    mockUsersGet.mockResolvedValue({
      data: {
        data: [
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
    mockUserPatch.mockResolvedValue({
      data: null,
      error: {
        status: 409,
        value: {
          error: {
            code: 'EMAIL_ALREADY_EXISTS',
            message: 'email already exists',
          },
        },
      },
    });

    renderWithProviders(<UsersView />);
    await screen.findByText('Bob Builder');

    await user.click(screen.getByRole('button', { name: /^edit$/i }));
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /email already exists/i
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('disables role selector when editing signed-in admin and refreshes auth state on self-edit', async () => {
    const user = userEvent.setup();
    mockAuthUser = {
      id: 'u-1',
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      role: 'admin',
      createdAt: new Date('2026-01-15T00:00:00.000Z'),
    };
    mockUsersGet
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
      })
      .mockResolvedValueOnce({
        data: {
          data: [
            {
              id: 'u-1',
              name: 'Ada Byron',
              email: 'ada@example.com',
              role: 'admin',
              createdAt: '2026-01-15T00:00:00.000Z',
            },
          ],
        },
        error: null,
      });
    mockUserPatch.mockResolvedValue({
      data: {
        data: {
          id: 'u-1',
          name: 'Ada Byron',
          email: 'ada@example.com',
          role: 'admin',
          createdAt: '2026-01-15T00:00:00.000Z',
        },
      },
      error: null,
    });

    renderWithProviders(<UsersView />);
    await screen.findByText('Ada Lovelace');

    await user.click(screen.getByRole('button', { name: /^edit$/i }));

    const roleSelect = screen.getByLabelText(/^role$/i);
    expect(roleSelect).toBeDisabled();

    const nameInput = screen.getByLabelText(/^name$/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Ada Byron');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(mockUserPatch).toHaveBeenCalledWith('u-1', {
        name: 'Ada Byron',
        email: 'ada@example.com',
        role: 'admin',
      });
    });
    expect(mockCheckAuth).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Ada Byron')).toBeInTheDocument();
  });

  it('disables Delete button for signed-in admin row and enables it for other users', async () => {
    mockAuthUser = {
      id: 'u-1',
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      role: 'admin',
      createdAt: new Date('2026-01-15T00:00:00.000Z'),
    };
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
    await screen.findByText('Ada Lovelace');

    const deleteButtons = screen.getAllByRole('button', { name: /^delete$/i });
    expect(deleteButtons).toHaveLength(2);
    expect(deleteButtons[0]).toBeDisabled();
    expect(deleteButtons[1]).toBeEnabled();
  });

  it('opens confirmation dialog, shows loading state, deletes user, shows toast, and reloads directory', async () => {
    const user = userEvent.setup();
    mockAuthUser = {
      id: 'u-1',
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      role: 'admin',
      createdAt: new Date('2026-01-15T00:00:00.000Z'),
    };
    mockUsersGet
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

    let resolveDelete: ((value: unknown) => void) | undefined;
    mockUserDelete.mockReturnValue(
      new Promise((resolve) => {
        resolveDelete = resolve;
      })
    );

    renderWithProviders(<UsersView />);
    await screen.findByText('Bob Builder');

    const deleteButtons = screen.getAllByRole('button', { name: /^delete$/i });
    await user.click(deleteButtons[1]!);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Bob Builder');
    expect(dialog).toHaveTextContent('bob@example.com');
    expect(dialog).toHaveTextContent(/permanent/i);
    expect(dialog).toHaveTextContent(/revokes active sessions/i);

    await user.click(screen.getByRole('button', { name: /delete user/i }));
    expect(
      screen.getByRole('button', { name: /deleting\.\.\./i })
    ).toBeDisabled();

    resolveDelete?.({ data: { data: { success: true } }, error: null });

    await waitFor(() => {
      expect(mockUserDelete).toHaveBeenCalledWith('u-2');
      expect(mockToastSuccess).toHaveBeenCalledWith(
        expect.stringMatching(/bob@example\.com/i)
      );
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(screen.queryByText('Bob Builder')).not.toBeInTheDocument();
    });
  });

  it('displays server error inside delete confirmation dialog and keeps it open', async () => {
    const user = userEvent.setup();
    mockAuthUser = {
      id: 'u-1',
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      role: 'admin',
      createdAt: new Date('2026-01-15T00:00:00.000Z'),
    };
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
            role: 'admin',
            createdAt: '2026-02-20T00:00:00.000Z',
          },
        ],
      },
      error: null,
    });
    mockUserDelete.mockResolvedValue({
      data: null,
      error: {
        status: 409,
        value: {
          error: {
            code: 'LAST_ADMIN_DELETION',
            message: 'cannot delete the last remaining administrator',
          },
        },
      },
    });

    renderWithProviders(<UsersView />);
    await screen.findByText('Bob Builder');

    const deleteButtons = screen.getAllByRole('button', { name: /^delete$/i });
    await user.click(deleteButtons[1]!);
    await user.click(screen.getByRole('button', { name: /delete user/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /cannot delete the last remaining administrator/i
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('closes delete confirmation dialog on cancel without calling delete API', async () => {
    const user = userEvent.setup();
    mockAuthUser = {
      id: 'u-1',
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      role: 'admin',
      createdAt: new Date('2026-01-15T00:00:00.000Z'),
    };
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
    await screen.findByText('Bob Builder');

    const deleteButtons = screen.getAllByRole('button', { name: /^delete$/i });
    await user.click(deleteButtons[1]!);
    await user.click(screen.getByRole('button', { name: /^cancel$/i }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mockUserDelete).not.toHaveBeenCalled();
  });

  it('toggles password visibility in Add User dialog and resets to hidden on close', async () => {
    const user = userEvent.setup();
    mockUsersGet.mockResolvedValue({
      data: { data: [] },
      error: null,
    });

    renderWithProviders(<UsersView />);
    await screen.findByText(/no users found/i);

    await user.click(screen.getByRole('button', { name: /add user/i }));

    const passwordInput = screen.getByLabelText(/^password$/i);
    expect(passwordInput).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(passwordInput).toHaveAttribute('type', 'text');
    expect(
      screen.getByRole('button', { name: 'Hide password' })
    ).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: /^cancel$/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /add user/i }));
    expect(screen.getByLabelText(/^password$/i)).toHaveAttribute(
      'type',
      'password'
    );
    expect(
      screen.getByRole('button', { name: 'Show password' })
    ).toHaveAttribute('aria-pressed', 'false');
  });

  it('toggles password visibility in Change Password dialog and resets to hidden on close', async () => {
    const user = userEvent.setup();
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
        ],
      },
      error: null,
    });

    renderWithProviders(<UsersView />);
    await screen.findByText('Ada Lovelace');

    await user.click(screen.getByRole('button', { name: /change password/i }));

    const passwordInput = screen.getByLabelText(/new password/i);
    expect(passwordInput).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(passwordInput).toHaveAttribute('type', 'text');
    expect(
      screen.getByRole('button', { name: 'Hide password' })
    ).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: /^cancel$/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /change password/i }));
    expect(screen.getByLabelText(/new password/i)).toHaveAttribute(
      'type',
      'password'
    );
    expect(
      screen.getByRole('button', { name: 'Show password' })
    ).toHaveAttribute('aria-pressed', 'false');
  });
});
