import type { ReactNode } from 'react';
import type { GuardConfig } from '@repo/contracts';
import {
  fireEvent,
  renderWithProviders,
  screen,
  waitFor,
  act,
} from '../../utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GuardView } from '@/modules/guard';
import { fakeLeafletState, resetFakeLeaflet } from '../../utils/fakeLeaflet';

const mockGet = vi.fn();
const mockPut = vi.fn();

vi.mock('@/lib/api', () => ({
  api: {
    guard: {
      get: (...args: unknown[]) => mockGet(...args),
      put: (...args: unknown[]) => mockPut(...args),
    },
    notifications: {
      get: () =>
        Promise.resolve({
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
        }),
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

vi.mock('sonner', async () => {
  const actual = await vi.importActual<typeof import('sonner')>('sonner');
  return {
    ...actual,
    toast: { ...actual.toast, success: vi.fn(), error: vi.fn() },
  };
});

vi.mock(
  'leaflet',
  async () => (await import('../../utils/fakeLeaflet')).fakeLeaflet
);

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

async function renderGuard() {
  const helpers = renderWithProviders(<GuardView />);
  await screen.findByLabelText(/^latitude$/i);
  return helpers;
}

async function renderWithMap() {
  const helpers = await renderGuard();
  await screen.findByTestId('guard-coordinate-map');
  return helpers;
}

function stubGeolocation(geolocation: unknown) {
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: geolocation,
  });
}

describe('GuardCoordinatePicker', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetFakeLeaflet();
    mockGet.mockResolvedValue(envelope(CONFIG));
    mockPut.mockResolvedValue(envelope(CONFIG));
  });

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'geolocation');
    vi.unstubAllGlobals();
  });

  it('centers the map on Jakarta when no coordinates are saved', async () => {
    await renderWithMap();

    expect(fakeLeafletState.maps).toHaveLength(1);
    expect(fakeLeafletState.maps[0]?.center).toEqual({
      lat: -6.2088,
      lng: 106.8456,
    });
  });

  it('centers the map on saved coordinates when present', async () => {
    mockGet.mockResolvedValue(
      envelope({ ...CONFIG, latitude: -6.2, longitude: 106.8 })
    );

    await renderWithMap();

    expect(fakeLeafletState.maps[0]?.center).toEqual({
      lat: -6.2,
      lng: 106.8,
    });
  });

  it('updates the coordinate inputs when the map is clicked', async () => {
    await renderWithMap();

    const clickHandler = fakeLeafletState.maps[0]?.handlers.get('click');
    act(() => {
      clickHandler?.({ latlng: { lat: -6.3, lng: 106.9 } } as never);
    });

    expect(screen.getByLabelText(/^latitude$/i)).toHaveValue('-6.3');
    expect(screen.getByLabelText(/^longitude$/i)).toHaveValue('106.9');
  });

  it('updates the coordinate inputs when the pin is dragged', async () => {
    await renderWithMap();

    const marker = fakeLeafletState.markers[0];
    const dragEndHandler = marker?.handlers.get('dragend');
    act(() => {
      marker?.setLatLng({ lat: -6.4, lng: 106.85 });
      dragEndHandler?.({} as never);
    });

    expect(screen.getByLabelText(/^latitude$/i)).toHaveValue('-6.4');
    expect(screen.getByLabelText(/^longitude$/i)).toHaveValue('106.85');
  });

  it('moves the pin and pans the map when valid coordinates are typed', async () => {
    await renderWithMap();

    fireEvent.change(screen.getByLabelText(/^latitude$/i), {
      target: { value: '-6.25' },
    });
    fireEvent.change(screen.getByLabelText(/^longitude$/i), {
      target: { value: '106.81' },
    });

    await waitFor(() =>
      expect(fakeLeafletState.markers[0]?.getLatLng()).toEqual({
        lat: -6.25,
        lng: 106.81,
      })
    );
    expect(fakeLeafletState.maps[0]?.panToCalls).toContainEqual({
      lat: -6.25,
      lng: 106.81,
    });
  });

  it('populates the inputs from browser geolocation on success', async () => {
    const { user } = await renderWithMap();
    stubGeolocation({
      getCurrentPosition: (
        success: (position: {
          coords: { latitude: number; longitude: number };
        }) => void
      ) => success({ coords: { latitude: -6.21, longitude: 106.82 } }),
    });

    await user.click(screen.getByRole('button', { name: /use my location/i }));

    expect(screen.getByLabelText(/^latitude$/i)).toHaveValue('-6.21');
    expect(screen.getByLabelText(/^longitude$/i)).toHaveValue('106.82');
  });

  it('shows permission-denied feedback and keeps the inputs unchanged', async () => {
    const { user } = await renderWithMap();
    stubGeolocation({
      getCurrentPosition: (
        _success: unknown,
        error: (err: { code: number }) => void
      ) => error({ code: 1 }),
    });

    await user.click(screen.getByRole('button', { name: /use my location/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /permission was denied/i
    );
    expect(screen.getByLabelText(/^latitude$/i)).toHaveValue('');
    expect(screen.getByLabelText(/^longitude$/i)).toHaveValue('');
  });

  it('shows a timeout message when geolocation times out', async () => {
    const { user } = await renderWithMap();
    stubGeolocation({
      getCurrentPosition: (
        _success: unknown,
        error: (err: { code: number }) => void
      ) => error({ code: 3 }),
    });

    await user.click(screen.getByRole('button', { name: /use my location/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/timed out/i);
  });

  it('shows a not-supported message when geolocation is unavailable', async () => {
    const { user } = await renderWithMap();
    stubGeolocation(undefined);

    await user.click(screen.getByRole('button', { name: /use my location/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /not supported/i
    );
  });

  it('ignores map clicks while settings are saving', async () => {
    mockPut.mockImplementation(() => new Promise(() => {}));
    const { user } = await renderWithMap();

    await user.click(
      screen.getByRole('button', { name: /save guard settings/i })
    );
    expect(
      await screen.findByRole('button', { name: /saving/i })
    ).toBeInTheDocument();

    const clickHandler = fakeLeafletState.maps[0]?.handlers.get('click');
    act(() => {
      clickHandler?.({ latlng: { lat: -6.3, lng: 106.9 } } as never);
    });

    expect(screen.getByLabelText(/^latitude$/i)).toHaveValue('');
    expect(screen.getByLabelText(/^longitude$/i)).toHaveValue('');
  });

  it('falls back to manual entry when the map fails to initialise', async () => {
    fakeLeafletState.failOnInit = true;
    await renderGuard();

    expect(
      await screen.findByText(/map unavailable here/i)
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^latitude$/i), {
      target: { value: '-6.26' },
    });
    expect(screen.getByLabelText(/^latitude$/i)).toHaveValue('-6.26');
  });
});
