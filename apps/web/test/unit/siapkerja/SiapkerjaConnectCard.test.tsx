import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders, screen, waitFor } from '../../utils';
import { fireEvent } from '@testing-library/react';
import { SiapkerjaConnectCard } from '@/modules/siapkerja';

const mockGet = vi.fn();
const mockPost = vi.fn();

vi.mock('@/lib/api', () => ({
  api: {
    siapkerja: {
      connection: {
        get: (...args: unknown[]) => mockGet(...args),
        post: (...args: unknown[]) => mockPost(...args),
      },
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
    expect(screen.queryByText('Connected')).not.toBeInTheDocument();
  });

  it('renders connected status, last verified time, and the synced participant summary', async () => {
    mockGet.mockResolvedValue({
      data: { data: CONNECTED },
      error: null,
    });

    renderWithProviders(<SiapkerjaConnectCard isAuthenticated />);

    expect(await screen.findByText('Connected')).toBeInTheDocument();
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

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'invalid SiapKerja credentials'
    );
    expect(
      screen.getByRole('button', { name: /connect siapkerja/i })
    ).toBeInTheDocument();
  });
});
