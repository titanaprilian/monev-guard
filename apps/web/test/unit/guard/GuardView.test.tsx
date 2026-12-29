import type { ReactNode } from 'react';
import type { GuardConfig } from '@repo/contracts';
import { fireEvent, renderWithProviders, screen, waitFor } from '../../utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { GuardView } from '@/modules/guard';
import { resetFakeLeaflet } from '../../utils/fakeLeaflet';

const mockGet = vi.fn();
const mockPut = vi.fn();
const mockNotifGet = vi.fn();

vi.mock('@/lib/api', () => ({
  api: {
    guard: {
      get: (...args: unknown[]) => mockGet(...args),
      put: (...args: unknown[]) => mockPut(...args),
    },
    notifications: {
      get: (...args: unknown[]) => mockNotifGet(...args),
      put: vi.fn(),
      test: { post: vi.fn() },
      telegram: { link: { post: vi.fn() }, delete: vi.fn() },
    },
  },
}));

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

vi.mock(
  'leaflet',
  async () => (await import('../../utils/fakeLeaflet')).fakeLeaflet
);

vi.mock('sonner', async () => {
  const actual = await vi.importActual<typeof import('sonner')>('sonner');
  return {
    ...actual,
    toast: { ...actual.toast, success: vi.fn(), error: vi.fn() },
  };
});

const CONFIG: GuardConfig = {
  autoAbsen: false,
  clockInTime: '17:00',
  offDays: ['saturday', 'sunday'],
  skipNationalHolidays: true,
  location: null,
  latitude: null,
  longitude: null,
  siapkerjaConnected: true,
  locationFromProfile: false,
};

function envelope(config: GuardConfig) {
  return { data: { data: config }, error: null };
}

describe('GuardView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetFakeLeaflet();
    mockGet.mockResolvedValue(envelope(CONFIG));
    mockPut.mockResolvedValue(envelope(CONFIG));
    mockNotifGet.mockResolvedValue({
      data: {
        data: {
          telegramConfigured: false,
          telegramConnected: false,
          telegramChatId: null,
          remindBeforeGuard: true,
          notifyAutoAbsenOutcome: true,
          leadMinutes: 180,
          intervalMinutes: 30,
        },
      },
      error: null,
    });
  });

  it('renders the saved guard settings form', async () => {
    renderWithProviders(<GuardView />);

    expect(
      await screen.findByRole('heading', { name: /auto-absen & guard/i })
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('combobox', { name: /clock-in hour/i })
    ).toHaveTextContent('17');
    expect(
      screen.getByRole('combobox', { name: /clock-in minute/i })
    ).toHaveTextContent('00');
    expect(screen.getByText(/17:00-23:00 WIB window/i)).toBeInTheDocument();
    expect(
      screen.getByRole('switch', { name: /enable auto-absen/i })
    ).toHaveAttribute('aria-checked', 'false');
    const latitude = screen.getByLabelText(/^latitude$/i);
    expect(latitude).toHaveAttribute('type', 'text');
    expect(latitude).toHaveAttribute('inputmode', 'decimal');
    const longitude = screen.getByLabelText(/^longitude$/i);
    expect(longitude).toHaveAttribute('type', 'text');
    expect(longitude).toHaveAttribute('inputmode', 'decimal');
    expect(screen.getByLabelText(/skip national holidays/i)).toBeChecked();
    expect(screen.getByLabelText('Saturday')).toBeChecked();
    expect(screen.getByLabelText('Sunday')).toBeChecked();
    expect(screen.getByLabelText('Monday')).not.toBeChecked();
  });

  it.fails(
    'offers discoverable, task-focused help for Guard configuration',
    async () => {
      const { user } = renderWithProviders(<GuardView />);
      await screen.findByRole('heading', { name: /auto-absen & guard/i });

      await user.click(
        screen.getByRole('button', { name: /how to configure guard/i })
      );

      expect(
        await screen.findByText(/choose your working days and clock-in time/i)
      ).toBeVisible();
      expect(
        screen.getByText(/holiday skipping.*indonesian national holidays/i)
      ).toBeVisible();
      expect(
        screen.getByText(/location and coordinates.*check-in/i)
      ).toBeVisible();
    }
  );

  it('prompts to connect SiapKerja and disables auto-absen when disconnected', async () => {
    mockGet.mockResolvedValue(
      envelope({ ...CONFIG, siapkerjaConnected: false })
    );

    renderWithProviders(<GuardView />);

    const autoAbsen = await screen.findByLabelText(/enable auto-absen/i);
    expect(autoAbsen).toBeDisabled();
    expect(
      screen.getByText(/connect your siapkerja account/i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', {
        name: /connect siapkerja in account settings/i,
      })
    ).toHaveAttribute('href', '/profile');
  });

  it('shows the SiapKerja company address fallback hint', async () => {
    mockGet.mockResolvedValue(
      envelope({
        ...CONFIG,
        location: 'Jl. Jenderal Sudirman 1, Jakarta',
        locationFromProfile: true,
      })
    );

    renderWithProviders(<GuardView />);

    expect(
      await screen.findByText(
        /using your siapkerja company address: jl\. jenderal sudirman 1, jakarta/i
      )
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/^check-in location$/i)).toHaveValue('');
  });

  it('saves the edited configuration and reports success', async () => {
    mockPut.mockResolvedValue(
      envelope({
        ...CONFIG,
        autoAbsen: true,
        clockInTime: '17:30',
        offDays: ['monday', 'saturday'],
        skipNationalHolidays: false,
        location: 'Site A',
        latitude: -6.2,
        longitude: 106.8,
      })
    );
    const { user } = renderWithProviders(<GuardView />);

    const autoAbsen = await screen.findByLabelText(/enable auto-absen/i);
    await user.click(autoAbsen);
    await user.click(
      screen.getByRole('combobox', { name: /clock-in minute/i })
    );
    await user.click(await screen.findByRole('option', { name: '30' }));
    await user.click(screen.getByLabelText('Sunday'));
    await user.click(screen.getByLabelText('Monday'));
    await user.click(screen.getByLabelText(/skip national holidays/i));
    fireEvent.change(screen.getByLabelText(/^check-in location$/i), {
      target: { value: 'Site A' },
    });
    fireEvent.change(screen.getByLabelText(/^latitude$/i), {
      target: { value: '-6.2' },
    });
    fireEvent.change(screen.getByLabelText(/^longitude$/i), {
      target: { value: '106.8' },
    });

    await user.click(
      screen.getByRole('button', { name: /save guard settings/i })
    );

    await waitFor(() => expect(mockPut).toHaveBeenCalledTimes(1));
    expect(mockPut).toHaveBeenCalledWith({
      autoAbsen: true,
      clockInTime: '17:30',
      offDays: ['monday', 'saturday'],
      skipNationalHolidays: false,
      location: 'Site A',
      latitude: -6.2,
      longitude: 106.8,
    });
    expect(
      await screen.findByText(/guard settings saved/i)
    ).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith('Guard settings saved.');
  });

  it('locks minute to 00 when hour is changed to 23 and saves 23:00', async () => {
    const { user } = renderWithProviders(<GuardView />);

    await screen.findByRole('combobox', { name: /clock-in hour/i });

    await user.click(
      screen.getByRole('combobox', { name: /clock-in minute/i })
    );
    await user.click(await screen.findByRole('option', { name: '30' }));
    expect(
      screen.getByRole('combobox', { name: /clock-in minute/i })
    ).toHaveTextContent('30');

    await user.click(screen.getByRole('combobox', { name: /clock-in hour/i }));
    await user.click(await screen.findByRole('option', { name: '23' }));

    expect(
      screen.getByRole('combobox', { name: /clock-in minute/i })
    ).toHaveTextContent('00');
    expect(
      screen.getByRole('combobox', { name: /clock-in minute/i })
    ).toBeDisabled();

    await user.click(
      screen.getByRole('button', { name: /save guard settings/i })
    );

    await waitFor(() => expect(mockPut).toHaveBeenCalledTimes(1));
    expect(mockPut).toHaveBeenCalledWith(
      expect.objectContaining({ clockInTime: '23:00' })
    );
  });

  it('shows semantic status badges, next scheduled run when armed, and reset controls', async () => {
    const { user } = renderWithProviders(<GuardView />);

    expect(await screen.findByText('Paused')).toBeInTheDocument();
    expect(screen.getByText('Paused')).toHaveClass('rounded-full');
    expect(
      screen.getByRole('combobox', { name: /clock-in hour/i })
    ).toHaveClass('mono', 'tabular-nums');
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();

    await user.click(screen.getByLabelText(/enable auto-absen/i));
    expect(screen.getByText('Setup incomplete')).toBeInTheDocument();
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^check-in location$/i), {
      target: { value: 'Site A' },
    });
    fireEvent.change(screen.getByLabelText(/^latitude$/i), {
      target: { value: '-6.2' },
    });
    fireEvent.change(screen.getByLabelText(/^longitude$/i), {
      target: { value: '106.8' },
    });

    expect(screen.getByText('Armed')).toBeInTheDocument();
    expect(screen.getByText('Armed')).toHaveClass(
      'rounded-full',
      'bg-primary',
      'shadow-primary'
    );
    expect(screen.getByText(/next scheduled run:/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByText('Paused')).toBeInTheDocument();
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/^check-in location$/i)).toHaveValue('');
  });

  it('requires location and coordinates before arming auto-absen', async () => {
    const { user } = renderWithProviders(<GuardView />);

    await user.click(await screen.findByLabelText(/enable auto-absen/i));
    await user.click(
      screen.getByRole('button', { name: /save guard settings/i })
    );

    expect(
      screen.getByText(/enter a check-in location before arming auto-absen/i)
    ).toBeInTheDocument();
    expect(mockPut).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/^check-in location$/i), {
      target: { value: 'Site A' },
    });
    await user.click(
      screen.getByRole('button', { name: /save guard settings/i })
    );

    expect(
      screen.getByText(
        /enter latitude and longitude coordinates before arming auto-absen/i
      )
    ).toBeInTheDocument();
    expect(mockPut).not.toHaveBeenCalled();
  });

  it('rejects a lone coordinate locally without calling the API', async () => {
    const { user } = renderWithProviders(<GuardView />);

    await screen.findByLabelText(/enable auto-absen/i);
    fireEvent.change(screen.getByLabelText(/^latitude$/i), {
      target: { value: '-6.2' },
    });

    await user.click(
      screen.getByRole('button', { name: /save guard settings/i })
    );

    expect(
      screen.getByText(/enter both latitude and longitude/i)
    ).toBeInTheDocument();
    expect(mockPut).not.toHaveBeenCalled();
  });

  it('surfaces a save error returned by the API', async () => {
    mockPut.mockResolvedValue({
      data: null,
      error: {
        status: 400,
        value: {
          error: {
            code: 'GUARD_REQUIRES_SIAPKERJA',
            message: 'connect a SiapKerja account before enabling auto-absen',
          },
        },
      },
    });
    const { user } = renderWithProviders(<GuardView />);

    await screen.findByLabelText(/enable auto-absen/i);
    await user.click(
      screen.getByRole('button', { name: /save guard settings/i })
    );

    expect(
      await screen.findByText(
        /connect a siapkerja account before enabling auto-absen/i
      )
    ).toBeInTheDocument();
  });

  it('treats a malformed load response as an error', async () => {
    mockGet.mockResolvedValue({ data: null, error: null });

    renderWithProviders(<GuardView />);

    expect(
      await screen.findByText('Failed to load guard settings.')
    ).toBeInTheDocument();
  });

  it('surfaces a thrown save failure', async () => {
    mockPut.mockRejectedValue(new Error('offline'));
    const { user } = renderWithProviders(<GuardView />);

    await screen.findByLabelText(/enable auto-absen/i);
    await user.click(
      screen.getByRole('button', { name: /save guard settings/i })
    );

    expect(await screen.findByText('offline')).toBeInTheDocument();
  });

  it('shows a load error with a working retry action', async () => {
    mockGet
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce(envelope(CONFIG));
    const { user } = renderWithProviders(<GuardView />);

    expect(await screen.findByText('network down')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /retry/i }));

    expect(
      await screen.findByLabelText(/enable auto-absen/i)
    ).toBeInTheDocument();
    expect(mockGet).toHaveBeenCalledTimes(2);
  });

  it('renders the sticky Next Run Preview rail with live state and coordinates', async () => {
    const { user } = renderWithProviders(<GuardView />);

    const preview = await screen.findByRole('complementary', {
      name: /next run preview/i,
    });
    expect(preview).toHaveTextContent(/paused — manual clock-in/i);
    expect(preview).toHaveTextContent(/not set/i);

    await user.click(screen.getByLabelText(/enable auto-absen/i));
    fireEvent.change(screen.getByLabelText(/^check-in location$/i), {
      target: { value: 'Menara BCA' },
    });
    fireEvent.change(screen.getByLabelText(/^latitude$/i), {
      target: { value: '-6.2000' },
    });
    fireEvent.change(screen.getByLabelText(/^longitude$/i), {
      target: { value: '106.8167' },
    });

    expect(preview).toHaveTextContent(/armed — auto-absen active/i);
    expect(preview).toHaveTextContent('-6.2000, 106.8167');
    expect(preview).toHaveTextContent('Menara BCA');
  });
});
