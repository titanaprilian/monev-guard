import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderWithProviders, screen, waitFor } from '../../utils';
import { LogoutButton } from '@/modules/auth';

const mockNavigate = vi.fn();
const mockLogout = vi.fn();

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => mockNavigate,
}));

vi.mock('@/modules/auth/internal/store', () => ({
  useAuthStore: (
    selector: (state: { logout: () => Promise<void> }) => unknown
  ) => selector({ logout: mockLogout }),
}));

describe('LogoutButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('disables the button while logout is in flight and navigates after completion', async () => {
    let resolveLogout!: () => void;
    mockLogout.mockReturnValue(
      new Promise<void>((resolve) => {
        resolveLogout = resolve;
      })
    );

    const { user } = renderWithProviders(<LogoutButton />);

    const button = screen.getByRole('button', { name: /^logout$/i });
    expect(button).toBeEnabled();

    await user.click(button);

    expect(mockLogout).toHaveBeenCalledTimes(1);
    const pendingButton = screen.getByRole('button', {
      name: /logging out/i,
    });
    expect(pendingButton).toBeDisabled();
    expect(pendingButton).toHaveAttribute('aria-busy', 'true');

    resolveLogout();

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith({ to: '/login' });
    });
    expect(screen.getByRole('button', { name: /^logout$/i })).toBeEnabled();
  });

  it('calls onLogoutSuccess when provided instead of navigating', async () => {
    mockLogout.mockResolvedValue(undefined);
    const onLogoutSuccess = vi.fn();

    const { user } = renderWithProviders(
      <LogoutButton onLogoutSuccess={onLogoutSuccess} />
    );

    await user.click(screen.getByRole('button', { name: /^logout$/i }));

    await waitFor(() => {
      expect(onLogoutSuccess).toHaveBeenCalledTimes(1);
    });
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
