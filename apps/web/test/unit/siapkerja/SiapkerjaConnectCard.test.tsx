import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders, screen, waitFor, within } from '../../utils';
import { fireEvent } from '@testing-library/react';
import { SiapkerjaConnectCard } from '@/modules/siapkerja';

const mockGet = vi.fn();
const mockPost = vi.fn();
const mockPut = vi.fn();
const mockVerify = vi.fn();
const mockDelete = vi.fn();

vi.mock('@/lib/api', () => ({
  api: {
    siapkerja: {
      connection: {
        get: (...args: unknown[]) => mockGet(...args),
        post: (...args: unknown[]) => mockPost(...args),
        put: (...args: unknown[]) => mockPut(...args),
      },
      verify: {
        post: (...args: unknown[]) => mockVerify(...args),
      },
      delete: (...args: unknown[]) => mockDelete(...args),
    },
  },
}));

const CONNECTED = {
  connected: true,
  siapkerjaUsername: 'ani@example.com',
  lastVerifiedAt: '2026-12-11T02:00:00.000Z',
  profile: {
    fullname: 'Ani Lestari',
    mitra: 'PT Maju',
    position: 'Frontend Developer',
    participantId: 'participant-42',
    startDate: '2026-01-05',
    endDate: '2026-06-05',
    companyAddress: 'Jl. Jenderal Sudirman 1, Jakarta',
  },
};

describe('SiapkerjaConnectCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGet.mockResolvedValue({
      data: { data: { connected: false } },
      error: null,
    });
  });

  it('is hidden and does not query the API when unauthenticated', () => {
    const { container } = renderWithProviders(
      <SiapkerjaConnectCard isAuthenticated={false} />
    );

    expect(container).toBeEmptyDOMElement();
    expect(mockGet).not.toHaveBeenCalled();
  });

  it('renders the onboarding form when authenticated and disconnected', async () => {
    renderWithProviders(<SiapkerjaConnectCard isAuthenticated />);

    expect(
      await screen.findByRole('heading', { name: /siapkerja account/i })
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(/siapkerja username or email/i)
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/siapkerja password/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /connect siapkerja/i })
    ).toBeInTheDocument();
    const disconnectedBadge = screen.getByText('Not connected');
    expect(disconnectedBadge).toHaveAttribute(
      'data-connection-state',
      'disconnected'
    );
    expect(disconnectedBadge.className).toContain('var(--error)');
    expect(disconnectedBadge.className).toContain('rounded-full');
    expect(screen.queryByText('Connected')).not.toBeInTheDocument();
  });

  it('renders connected status, last verified time, and the synced participant summary', async () => {
    mockGet.mockResolvedValue({
      data: { data: CONNECTED },
      error: null,
    });

    renderWithProviders(<SiapkerjaConnectCard isAuthenticated />);

    expect(await screen.findByText('Connected')).toBeInTheDocument();
    const connectedBadge = screen.getByText('Connected');
    expect(connectedBadge).toHaveAttribute(
      'data-connection-state',
      'connected'
    );
    expect(connectedBadge.className).toContain('var(--success)');
    expect(screen.getByText('SiapKerja username')).toBeInTheDocument();
    expect(screen.getByText('Last verified')).toBeInTheDocument();
    expect(screen.getByText('Full name')).toBeInTheDocument();
    expect(screen.getByText('Host company (Mitra)')).toBeInTheDocument();
    expect(screen.getByText('Position')).toBeInTheDocument();
    expect(screen.queryByText('siapkerja.username')).not.toBeInTheDocument();
    expect(screen.queryByText('last_verified_at')).not.toBeInTheDocument();
    expect(screen.queryByText('participant.fullname')).not.toBeInTheDocument();
    expect(screen.queryByText('participant.mitra')).not.toBeInTheDocument();
    expect(screen.queryByText('participant.position')).not.toBeInTheDocument();
    expect(screen.getByText('ani@example.com')).toBeInTheDocument();
    expect(screen.getByText('Ani Lestari')).toBeInTheDocument();
    expect(screen.getByText('PT Maju')).toBeInTheDocument();
    expect(screen.getByText('Frontend Developer')).toBeInTheDocument();
    const lastVerified = screen.getByTestId('siapkerja-last-verified');
    expect(lastVerified).not.toHaveTextContent('Invalid Date');
    expect(lastVerified.textContent).not.toHaveLength(0);
    expect(
      screen.queryByLabelText(/siapkerja password/i)
    ).not.toBeInTheDocument();
  });

  it('submits credentials and swaps to the connected summary on success', async () => {
    mockPost.mockResolvedValue({
      data: { data: CONNECTED },
      error: null,
    });

    const { user } = renderWithProviders(
      <SiapkerjaConnectCard isAuthenticated />
    );

    await screen.findByLabelText(/siapkerja username or email/i);
    await user.type(
      screen.getByLabelText(/siapkerja username or email/i),
      'ani@example.com'
    );
    await user.type(
      screen.getByLabelText(/siapkerja password/i),
      'rahasiaku-123'
    );
    await user.click(
      screen.getByRole('button', { name: /connect siapkerja/i })
    );

    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith({
        username: 'ani@example.com',
        password: 'rahasiaku-123',
      });
    });
    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(screen.getByText('PT Maju')).toBeInTheDocument();
    expect(screen.queryByText('rahasiaku-123')).not.toBeInTheDocument();
  });

  it('shows the API error without clearing the form when credentials are rejected', async () => {
    mockPost.mockResolvedValue({
      data: null,
      error: {
        status: 401,
        value: {
          error: {
            code: 'INVALID_SIAPKERJA_CREDENTIALS',
            message: 'invalid SiapKerja credentials',
          },
        },
      },
    });

    renderWithProviders(<SiapkerjaConnectCard isAuthenticated />);

    fireEvent.change(
      await screen.findByLabelText(/siapkerja username or email/i),
      { target: { value: 'ani@example.com' } }
    );
    fireEvent.change(screen.getByLabelText(/siapkerja password/i), {
      target: { value: 'wrong-password' },
    });
    fireEvent.click(screen.getByRole('button', { name: /connect siapkerja/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('invalid SiapKerja credentials');
    expect(alert.className).toContain('rounded-control');
    expect(alert.className).toContain('border');
    expect(
      screen.getByRole('button', { name: /connect siapkerja/i })
    ).toBeInTheDocument();
  });

  it('offers re-verify, update credentials, and disconnect actions when connected', async () => {
    mockGet.mockResolvedValue({ data: { data: CONNECTED }, error: null });

    renderWithProviders(<SiapkerjaConnectCard isAuthenticated />);

    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /re-verify/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /update credentials/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /^disconnect$/i })
    ).toBeInTheDocument();
  });

  it('shows a pending state, re-verifies, and refreshes the displayed profile', async () => {
    mockGet.mockResolvedValue({ data: { data: CONNECTED }, error: null });
    const gate = Promise.withResolvers<{
      data: { data: typeof CONNECTED } | null;
      error: null;
    }>();
    mockVerify.mockReturnValue(gate.promise);

    const { user } = renderWithProviders(
      <SiapkerjaConnectCard isAuthenticated />
    );
    expect(await screen.findByText('Connected')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /re-verify/i }));

    expect(
      screen.getByRole('button', { name: /re-verifying\.\.\./i })
    ).toBeDisabled();
    expect(mockVerify).toHaveBeenCalledTimes(1);

    gate.resolve({
      data: {
        data: {
          ...CONNECTED,
          lastVerifiedAt: '2026-12-12T08:30:00.000Z',
          profile: { ...CONNECTED.profile, fullname: 'Ani Terverifikasi' },
        },
      },
      error: null,
    });

    expect(await screen.findByText('Ani Terverifikasi')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /re-verify/i })
    ).not.toBeDisabled();
  });

  it('surfaces a re-verify failure and keeps the connected status', async () => {
    mockGet.mockResolvedValue({ data: { data: CONNECTED }, error: null });
    mockVerify.mockResolvedValue({
      data: null,
      error: {
        value: {
          error: {
            code: 'INVALID_SIAPKERJA_CREDENTIALS',
            message: 'invalid SiapKerja credentials',
          },
        },
      },
    });

    const { user } = renderWithProviders(
      <SiapkerjaConnectCard isAuthenticated />
    );
    expect(await screen.findByText('Connected')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /re-verify/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'invalid SiapKerja credentials'
    );
    expect(screen.getByText('Connected')).toBeInTheDocument();
    expect(screen.getByText('ani@example.com')).toBeInTheDocument();
  });

  it('updates credentials after verification and reflects the new username', async () => {
    mockGet.mockResolvedValue({ data: { data: CONNECTED }, error: null });
    mockPut.mockResolvedValue({
      data: {
        data: {
          ...CONNECTED,
          siapkerjaUsername: 'baru@example.com',
          profile: { ...CONNECTED.profile, fullname: 'Budi Santoso' },
        },
      },
      error: null,
    });

    const { user } = renderWithProviders(
      <SiapkerjaConnectCard isAuthenticated />
    );
    expect(await screen.findByText('Connected')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /update credentials/i })
    );
    const dialog = await screen.findByRole('dialog', {
      name: /update credentials/i,
    });

    const usernameInput = within(dialog).getByLabelText(
      /siapkerja username or email/i
    );
    await user.clear(usernameInput);
    await user.type(usernameInput, 'baru@example.com');
    await user.type(
      within(dialog).getByLabelText(/siapkerja password/i),
      'rahasiaku-456'
    );
    await user.click(
      within(dialog).getByRole('button', { name: /save credentials/i })
    );

    await waitFor(() => {
      expect(mockPut).toHaveBeenCalledWith({
        username: 'baru@example.com',
        password: 'rahasiaku-456',
      });
    });
    expect(await screen.findByText('Budi Santoso')).toBeInTheDocument();
    expect(screen.getByText('baru@example.com')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps the credentials dialog open and shows the API error when verification fails', async () => {
    mockGet.mockResolvedValue({ data: { data: CONNECTED }, error: null });
    mockPut.mockResolvedValue({
      data: null,
      error: {
        value: {
          error: {
            code: 'INVALID_SIAPKERJA_CREDENTIALS',
            message: 'invalid SiapKerja credentials',
          },
        },
      },
    });

    const { user } = renderWithProviders(
      <SiapkerjaConnectCard isAuthenticated />
    );
    expect(await screen.findByText('Connected')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /update credentials/i })
    );
    const dialog = await screen.findByRole('dialog', {
      name: /update credentials/i,
    });
    await user.type(
      within(dialog).getByLabelText(/siapkerja password/i),
      'wrong-password'
    );
    await user.click(
      within(dialog).getByRole('button', { name: /save credentials/i })
    );

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'invalid SiapKerja credentials'
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('ani@example.com')).toBeInTheDocument();
  });

  it('disconnects after confirmation and returns to the connect form', async () => {
    mockGet.mockResolvedValue({ data: { data: CONNECTED }, error: null });
    mockDelete.mockResolvedValue({
      data: { data: { connected: false } },
      error: null,
    });

    const { user } = renderWithProviders(
      <SiapkerjaConnectCard isAuthenticated />
    );
    expect(await screen.findByText('Connected')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^disconnect$/i }));
    const dialog = await screen.findByRole('dialog', {
      name: /disconnect siapkerja account/i,
    });
    expect(dialog).toHaveTextContent('ani@example.com');

    await user.click(
      within(dialog).getByRole('button', { name: /disconnect account/i })
    );

    await waitFor(() => {
      expect(mockDelete).toHaveBeenCalledTimes(1);
    });
    expect(
      await screen.findByRole('button', { name: /connect siapkerja/i })
    ).toBeInTheDocument();
    expect(screen.queryByText('Connected')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the disconnect error inside the confirmation dialog and keeps the connection', async () => {
    mockGet.mockResolvedValue({ data: { data: CONNECTED }, error: null });
    mockDelete.mockResolvedValue({
      data: null,
      error: {
        value: {
          error: { code: 'SIAPKERJA_UPSTREAM', message: 'SiapKerja is down' },
        },
      },
    });

    const { user } = renderWithProviders(
      <SiapkerjaConnectCard isAuthenticated />
    );
    expect(await screen.findByText('Connected')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^disconnect$/i }));
    const dialog = await screen.findByRole('dialog', {
      name: /disconnect siapkerja account/i,
    });
    await user.click(
      within(dialog).getByRole('button', { name: /disconnect account/i })
    );

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'SiapKerja is down'
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Connected')).toBeInTheDocument();
  });
});
