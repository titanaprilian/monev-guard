import type { NotificationConfig } from '@repo/contracts';
import { renderWithProviders, screen, waitFor } from '../../utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { GuardNotificationsCard } from '@/modules/guard/internal/GuardNotificationsCard';

const mockGet = vi.fn();
const mockPut = vi.fn();
const mockLinkPost = vi.fn();
const mockDisconnect = vi.fn();
const mockTestPost = vi.fn();

vi.mock('@/lib/api', () => ({
  api: {
    notifications: {
      get: (...args: unknown[]) => mockGet(...args),
      put: (...args: unknown[]) => mockPut(...args),
      telegram: {
        link: {
          post: (...args: unknown[]) => mockLinkPost(...args),
        },
        delete: (...args: unknown[]) => mockDisconnect(...args),
      },
      test: {
        post: (...args: unknown[]) => mockTestPost(...args),
      },
    },
  },
}));

vi.mock('sonner', async () => {
  const actual = await vi.importActual<typeof import('sonner')>('sonner');
  return {
    ...actual,
    toast: { ...actual.toast, success: vi.fn(), error: vi.fn() },
  };
});

const BASE_CONFIG: NotificationConfig = {
  telegramConfigured: true,
  telegramConnected: false,
  telegramChatId: null,
  remindBeforeGuard: true,
  notifyAutoAbsenOutcome: true,
  leadMinutes: 180,
  intervalMinutes: 30,
};

function envelope<T>(data: T) {
  return { data: { data }, error: null };
}

describe('GuardNotificationsCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGet.mockResolvedValue(envelope(BASE_CONFIG));
    mockPut.mockResolvedValue(envelope(BASE_CONFIG));
    mockLinkPost.mockResolvedValue(
      envelope({
        deepLink: 'https://t.me/monev_guard_bot?start=abc123',
        expiresAt: '2026-12-29T05:10:00.000Z',
      })
    );
    mockDisconnect.mockResolvedValue(
      envelope({
        ...BASE_CONFIG,
        telegramConnected: false,
        telegramChatId: null,
      })
    );
    mockTestPost.mockResolvedValue(envelope({ sent: true }));
  });

  it('shows server unconfigured notice without errors when TELEGRAM_BOT_TOKEN is unset', async () => {
    mockGet.mockResolvedValue(
      envelope({ ...BASE_CONFIG, telegramConfigured: false })
    );

    renderWithProviders(<GuardNotificationsCard />);

    expect(
      await screen.findByText(/telegram bot is not configured on the server/i)
    ).toBeInTheDocument();
    expect(screen.getByText('Not configured')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /connect telegram/i })
    ).not.toBeInTheDocument();
  });

  it('generates a one-time Telegram deep link when clicking Connect Telegram', async () => {
    const { user } = renderWithProviders(<GuardNotificationsCard />);

    await user.click(
      await screen.findByRole('button', { name: /connect telegram/i })
    );

    await waitFor(() => expect(mockLinkPost).toHaveBeenCalledTimes(1));
    const link = await screen.findByRole('link', { name: /open in telegram/i });
    expect(link).toHaveAttribute(
      'href',
      'https://t.me/monev_guard_bot?start=abc123'
    );
    expect(screen.getByText(/one-time link expires at/i)).toBeInTheDocument();
  });

  it('updates reminder toggles and preset selections and saves them', async () => {
    mockPut.mockResolvedValue(
      envelope({
        ...BASE_CONFIG,
        remindBeforeGuard: false,
        notifyAutoAbsenOutcome: true,
        leadMinutes: 120,
        intervalMinutes: 45,
      })
    );
    const { user } = renderWithProviders(<GuardNotificationsCard />);

    await user.click(
      await screen.findByRole('switch', { name: /remind before guard/i })
    );
    await user.click(screen.getByRole('button', { name: '2h' }));
    await user.click(screen.getByRole('button', { name: '45m' }));

    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /save notification settings/i })
    );

    await waitFor(() => expect(mockPut).toHaveBeenCalledTimes(1));
    expect(mockPut).toHaveBeenCalledWith({
      remindBeforeGuard: false,
      notifyAutoAbsenOutcome: true,
      leadMinutes: 120,
      intervalMinutes: 45,
    });
    expect(
      await screen.findByText(/notification settings saved/i)
    ).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith('Notification settings saved.');
  });

  it('supports sending a test notification and disconnecting when connected', async () => {
    mockGet.mockResolvedValue(
      envelope({
        ...BASE_CONFIG,
        telegramConnected: true,
        telegramChatId: '987654321',
      })
    );
    const { user } = renderWithProviders(<GuardNotificationsCard />);

    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(screen.getByText(/chat id: 987654321/i)).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /send test notification/i })
    );
    await waitFor(() => expect(mockTestPost).toHaveBeenCalledTimes(1));
    expect(
      await screen.findByText(/test notification sent to telegram/i)
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^disconnect$/i }));
    await waitFor(() => expect(mockDisconnect).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Not connected')).toBeInTheDocument();
  });

  it('reloads state and shows error when test notification is blocked (403)', async () => {
    mockGet
      .mockResolvedValueOnce(
        envelope({
          ...BASE_CONFIG,
          telegramConnected: true,
          telegramChatId: '987654321',
        })
      )
      .mockResolvedValueOnce(
        envelope({
          ...BASE_CONFIG,
          telegramConnected: false,
          telegramChatId: null,
        })
      );
    mockTestPost.mockResolvedValue({
      data: null,
      error: {
        status: 409,
        value: {
          error: {
            code: 'TELEGRAM_DELIVERY_BLOCKED',
            message:
              'Telegram bot is blocked; your Telegram chat has been unlinked',
          },
        },
      },
    });
    const { user } = renderWithProviders(<GuardNotificationsCard />);

    await user.click(
      await screen.findByRole('button', { name: /send test notification/i })
    );

    expect(
      await screen.findByText(/your telegram chat has been unlinked/i)
    ).toBeInTheDocument();
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Not connected')).toBeInTheDocument();
  });
});
