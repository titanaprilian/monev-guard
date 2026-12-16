import type { ReactNode } from 'react';
import { renderWithProviders, screen } from '../../utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Route } from '@/routes/index';

const mockHealthGet = vi.fn();
const mockConnectionGet = vi.fn();
const mockGuardGet = vi.fn();
const mockTodayGet = vi.fn();
const mockAttendanceGet = vi.fn();
const mockLogGet = vi.fn();

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (config: unknown) => config,
  useNavigate: () => vi.fn(),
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

vi.mock('@/lib/api', () => ({
  api: {
    health: {
      get: (...args: unknown[]) => mockHealthGet(...args),
    },
    siapkerja: {
      connection: {
        get: (...args: unknown[]) => mockConnectionGet(...args),
        post: vi.fn(),
        put: vi.fn(),
      },
      verify: { post: vi.fn() },
      delete: vi.fn(),
    },
    guard: { get: (...args: unknown[]) => mockGuardGet(...args) },
    attendances: {
      today: { get: (...args: unknown[]) => mockTodayGet(...args) },
      get: (...args: unknown[]) => mockAttendanceGet(...args),
    },
    'log-rotations': { get: (...args: unknown[]) => mockLogGet(...args) },
  },
}));

vi.mock('@/modules/auth', () => ({
  useAuth: () => ({
    user: {
      id: '1',
      email: 'test@example.com',
      name: 'Test User',
      createdAt: new Date('2025-01-01T12:00:00.000Z'),
    },
    isAuthenticated: true,
    isRegularUser: true,
    isLoading: false,
    error: null,
    checkAuth: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    logoutAll: vi.fn(),
  }),
}));

describe('Index route component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    mockConnectionGet.mockResolvedValue({
      data: { data: { connected: true } },
      error: null,
    });
    mockHealthGet.mockResolvedValue({
      data: { status: 'ok', db: true },
      error: null,
    });
    mockGuardGet.mockResolvedValue({
      data: {
        data: {
          autoAbsen: true,
          clockInTime: '17:00',
          offDays: ['saturday', 'sunday'],
          skipNationalHolidays: true,
          location: 'Office Jakarta',
          latitude: -6.2,
          longitude: 106.8,
          siapkerjaConnected: true,
          locationFromProfile: false,
        },
      },
      error: null,
    });
    mockTodayGet.mockResolvedValue({
      data: {
        data: {
          status: 'not_yet_absent',
          date: '2026-12-13',
          clockInTime: '17:00',
        },
      },
      error: null,
    });
    mockAttendanceGet.mockResolvedValue({ data: { data: [] }, error: null });
    mockLogGet.mockResolvedValue({ data: { data: [] }, error: null });
  });

  it('renders DashboardView inside the index route', async () => {
    const IndexComponent = (Route as unknown as { component: React.FC })
      .component;
    renderWithProviders(<IndexComponent />);

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Attendance Timecard',
      })
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: /Tonight · Auto-Absen/ })
    ).toBeInTheDocument();
  });
});
