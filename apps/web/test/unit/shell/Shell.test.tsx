import { renderWithProviders, screen, within } from '../../utils';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { Shell } from '@/modules/shell';
import { useUIStore } from '@/store/uiStore';
import { useAuth } from '@/modules/auth';

let mockPathname = '/';

const mockNavigate = vi.fn();

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    className,
    onClick,
    ...props
  }: {
    children: React.ReactNode;
    to: string;
    className?: string;
    onClick?: () => void;
    [key: string]: unknown;
  }) => (
    <a href={to} className={className} onClick={onClick} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => mockNavigate,
  useRouterState: ({
    select,
  }: {
    select: (state: { location: { pathname: string } }) => unknown;
  }) => select({ location: { pathname: mockPathname } }),
}));

vi.mock('@/modules/auth', () => ({
  useAuth: vi.fn(),
}));

const mockedUseAuth = vi.mocked(useAuth);

function setAuthUser(
  user: {
    id: string;
    email: string;
    name?: string;
    role?: 'admin' | 'user';
  } | null
) {
  mockedUseAuth.mockReturnValue({
    user: user
      ? {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role ?? 'user',
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
        }
      : null,
    isAuthenticated: Boolean(user),
    isLoading: false,
    error: null,
    isAdmin: user?.role === 'admin',
    isRegularUser: Boolean(user && (user.role ?? 'user') === 'user'),
    hasRole: (role) => (user ? (user.role ?? 'user') === role : false),
    checkAuth: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
    logoutAll: vi.fn(),
  });
}

describe('Shell layout component', () => {
  beforeEach(() => {
    mockPathname = '/';
    useUIStore.setState({ theme: 'light', sidebarCollapsed: false });
    setAuthUser({ id: '1', email: 'ada@example.com', name: 'Ada Lovelace' });
  });

  it('renders MonevGuard desktop wordmark and only real routes', () => {
    renderWithProviders(
      <Shell>
        <div data-testid="test-child">Hello Overview</div>
      </Shell>
    );

    expect(screen.getByTestId('test-child')).toBeInTheDocument();

    expect(
      screen.getByRole('navigation', { name: /breadcrumb/i })
    ).toHaveTextContent('MonevGuard / Overview');
    expect(screen.getByRole('complementary')).not.toHaveTextContent(
      /workspace|default/i
    );

    const wordmarkLogo = screen.getByRole('img', { name: 'MonevGuard' });
    expect(wordmarkLogo).toHaveTextContent('MonevGuard');
    const wordmarkImage = wordmarkLogo.querySelector('img');
    expect(wordmarkImage).toHaveAttribute('src', '/monev-guard-mobile.png');
    expect(wordmarkImage?.parentElement).toHaveClass(
      'rounded-control',
      'bg-[var(--brand-surface)]',
      'shadow-sheet'
    );
    expect(screen.getByRole('link', { name: 'Overview' })).toHaveAttribute(
      'href',
      '/'
    );
    expect(
      screen.getByRole('link', { name: 'Account & Sessions' })
    ).toHaveAttribute('href', '/profile');
    expect(
      screen.queryByRole('link', { name: 'Attendance History' })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /form pattern/i })
    ).not.toBeInTheDocument();

    expect(screen.queryByText('Analytics')).not.toBeInTheDocument();
    expect(screen.queryByText('Customers')).not.toBeInTheDocument();
    expect(screen.queryByText('Orders')).not.toBeInTheDocument();
    expect(screen.queryByText('Settings')).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Search…')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /notifications/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /logout/i })
    ).not.toBeInTheDocument();
  });

  it('highlights the active route and updates top bar breadcrumb dynamically', () => {
    mockPathname = '/';
    const { rerender } = renderWithProviders(
      <Shell>
        <div>Form Content</div>
      </Shell>
    );

    const breadcrumb = screen.getByRole('navigation', { name: /breadcrumb/i });

    const overviewLink = screen.getByRole('link', { name: 'Overview' });
    expect(overviewLink).toHaveAttribute('aria-current');
    expect(overviewLink).toHaveClass(
      'bg-card',
      'text-primary',
      'rounded-full',
      'shadow-sheet'
    );
    expect(overviewLink).not.toHaveClass('bg-primary');

    mockPathname = '/profile';
    rerender(
      <Shell>
        <div>Profile Content</div>
      </Shell>
    );

    expect(breadcrumb).toHaveTextContent('MonevGuard / Account & Sessions');
    expect(
      screen.getByRole('link', { name: 'Account & Sessions' })
    ).toHaveAttribute('aria-current', 'page');
  });

  it('toggles sidebar collapse with aria-expanded, aria-label, and title attributes', async () => {
    const { user } = renderWithProviders(
      <Shell>
        <div>Content</div>
      </Shell>
    );

    const toggleBtn = screen.getByRole('button', {
      name: /collapse sidebar/i,
    });
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    expect(toggleBtn).toHaveAttribute('title', 'Collapse sidebar');

    await user.click(toggleBtn);
    expect(useUIStore.getState().sidebarCollapsed).toBe(true);
    const collapsedLogo = screen.getByRole('img', { name: 'MonevGuard mark' });
    expect(collapsedLogo).toHaveClass('h-9', 'w-9', 'shrink-0');
    const collapsedImage = collapsedLogo.querySelector('img');
    expect(collapsedImage).toHaveAttribute('src', '/monev-guard-mobile.png');
    expect(collapsedImage?.parentElement).toHaveClass(
      'rounded-control',
      'bg-[var(--brand-surface)]',
      'shadow-sheet'
    );
    expect(collapsedLogo.closest('aside')).toHaveClass('w-20');
    const collapsedHeader = collapsedLogo.closest('aside')?.firstElementChild;
    expect(collapsedHeader).toHaveClass(
      'h-20',
      'flex-col',
      'items-center',
      'justify-center',
      'gap-1'
    );

    const expandBtn = screen.getByRole('button', { name: /expand sidebar/i });
    expect(expandBtn).toHaveClass('shrink-0');
    expect(expandBtn).not.toHaveClass('ml-auto');
    expect(expandBtn).toHaveAttribute('aria-expanded', 'false');
    expect(expandBtn).toHaveAttribute('title', 'Expand sidebar');

    const primaryNav = screen.getByRole('navigation', {
      name: /primary navigation/i,
    });
    for (const label of ['Overview', 'Account & Sessions']) {
      const link = within(primaryNav).getByRole('link', { name: label });
      expect(link).toHaveAttribute('aria-label', label);
      expect(link).toHaveAttribute('title', label);
    }

    const footerTrigger = screen.getByRole('button', {
      name: /ada lovelace — account menu/i,
    });
    expect(footerTrigger).toHaveAttribute('title', 'Ada Lovelace');
    expect(footerTrigger).toHaveAttribute('aria-expanded', 'false');

    await user.click(expandBtn);
    expect(useUIStore.getState().sidebarCollapsed).toBe(false);
  });

  it('renders deterministic user initials with zero external avatar URLs', () => {
    const { rerender } = renderWithProviders(
      <Shell>
        <div>Content</div>
      </Shell>
    );

    const externalImgs = Array.from(document.querySelectorAll('img')).filter(
      (img) => !img.getAttribute('src')?.startsWith('/')
    );
    expect(externalImgs).toHaveLength(0);
    expect(screen.getByText('AL')).toBeInTheDocument();
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByText('ada@example.com')).toBeInTheDocument();

    setAuthUser({
      id: '2',
      email: 'grace.hopper@example.com',
    });
    rerender(
      <Shell>
        <div>Content</div>
      </Shell>
    );

    expect(screen.getByText('GH')).toBeInTheDocument();
  });

  it('renders accessible theme toggle showing current mode and switches theme', async () => {
    const { user } = renderWithProviders(
      <Shell>
        <div>Content</div>
      </Shell>
    );

    const themeButton = screen.getByRole('button', {
      name: /theme: light\. switch to dark mode/i,
    });
    expect(themeButton).toHaveTextContent('Light');
    expect(useUIStore.getState().theme).toBe('light');

    await user.click(themeButton);
    expect(useUIStore.getState().theme).toBe('dark');
    expect(
      screen.getByRole('button', {
        name: /theme: dark\. switch to light mode/i,
      })
    ).toHaveTextContent('Dark');
    const darkLogo = screen.getByRole('img', { name: 'MonevGuard' });
    expect(darkLogo).toHaveTextContent('MonevGuard');
    const darkLogoImage = darkLogo.querySelector('img');
    expect(darkLogoImage).toHaveAttribute('src', '/monev-guard-mobile.png');
    expect(darkLogoImage?.parentElement).toHaveClass(
      'rounded-control',
      'bg-[var(--brand-surface)]',
      'shadow-sheet'
    );
  });

  it('keeps mobile drawer unmounted when closed, uses >= 44px touch targets, and closes on Escape and overlay click', async () => {
    const { user } = renderWithProviders(
      <Shell>
        <div>Content</div>
      </Shell>
    );

    expect(screen.queryByTestId('mobile-sidebar')).not.toBeInTheDocument();

    const openMenuBtn = screen.getByRole('button', { name: /open menu/i });
    expect(openMenuBtn).toHaveClass('min-h-[44px]', 'min-w-[44px]');

    await user.click(openMenuBtn);

    const mobileSidebar = screen.getByTestId('mobile-sidebar');
    expect(mobileSidebar).toBeInTheDocument();
    expect(
      within(mobileSidebar).getByRole('heading', { name: 'MonevGuard' })
    ).toBeInTheDocument();
    expect(mobileSidebar.querySelector('img')).toHaveAttribute(
      'src',
      '/monev-guard-mobile.png'
    );
    expect(mobileSidebar).toHaveAttribute('role', 'dialog');
    expect(mobileSidebar).toHaveClass('bg-sidebar');

    const closeMenuBtn = screen.getByRole('button', { name: /close menu/i });
    expect(closeMenuBtn).toHaveClass('min-h-[44px]', 'min-w-[44px]');

    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('mobile-sidebar')).not.toBeInTheDocument();

    await user.click(openMenuBtn);
    const overlay = screen.getByTestId('mobile-overlay');
    await user.click(overlay);
    expect(screen.queryByTestId('mobile-sidebar')).not.toBeInTheDocument();
  });

  it('renders single-word name and null-user fallback initials in user footer', () => {
    setAuthUser({ id: '3', email: 'ada@example.com', name: 'Ada' });
    const { rerender } = renderWithProviders(
      <Shell>
        <div>Content</div>
      </Shell>
    );

    expect(screen.getByText('AD')).toBeInTheDocument();
    expect(screen.getByText('Ada')).toBeInTheDocument();

    setAuthUser(null);
    rerender(
      <Shell>
        <div>Content</div>
      </Shell>
    );

    expect(screen.getByText('U')).toBeInTheDocument();
    expect(screen.getByText('Account')).toBeInTheDocument();
  });

  it('hides User Management navigation in desktop sidebar and mobile drawer for regular users', async () => {
    const user = userEvent.setup();
    setAuthUser({
      id: '4',
      email: 'member@example.com',
      name: 'Regular User',
      role: 'user',
    });

    renderWithProviders(
      <Shell>
        <div>Content</div>
      </Shell>
    );

    expect(
      screen.queryByRole('link', { name: 'User Management' })
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /open menu/i }));
    const mobileSidebar = screen.getByTestId('mobile-sidebar');
    expect(
      within(mobileSidebar).queryByRole('link', { name: 'User Management' })
    ).not.toBeInTheDocument();
  });

  it('shows User Management navigation in desktop sidebar and mobile drawer for admins', async () => {
    const user = userEvent.setup();
    mockPathname = '/users';
    setAuthUser({
      id: '5',
      email: 'admin@example.com',
      name: 'Admin User',
      role: 'admin',
    });

    renderWithProviders(
      <Shell>
        <div>Users Directory</div>
      </Shell>
    );

    const desktopLink = screen.getByRole('link', { name: 'User Management' });
    expect(desktopLink).toHaveAttribute('href', '/users');
    expect(desktopLink).toHaveAttribute('aria-current', 'page');

    const breadcrumb = screen.getByRole('navigation', { name: /breadcrumb/i });
    expect(within(breadcrumb).getByText('User Management')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /open menu/i }));
    const mobileSidebar = screen.getByTestId('mobile-sidebar');
    const mobileLink = within(mobileSidebar).getByRole('link', {
      name: 'User Management',
    });
    expect(mobileLink).toHaveAttribute('href', '/users');
  });

  it('shows Log Rotation navigation for regular users only', async () => {
    const user = userEvent.setup();
    setAuthUser({
      id: '6',
      email: 'member2@example.com',
      name: 'Regular User',
      role: 'user',
    });

    const { unmount } = renderWithProviders(
      <Shell>
        <div>Content</div>
      </Shell>
    );

    const link = screen.getByRole('link', { name: 'Log Rotation' });
    expect(link).toHaveAttribute('href', '/log-rotations');
    await user.click(screen.getByRole('button', { name: /open menu/i }));
    expect(
      within(screen.getByTestId('mobile-sidebar')).getByRole('link', {
        name: 'Log Rotation',
      })
    ).toBeInTheDocument();
    unmount();

    setAuthUser({
      id: '7',
      email: 'admin2@example.com',
      name: 'Admin User',
      role: 'admin',
    });
    renderWithProviders(
      <Shell>
        <div>Content</div>
      </Shell>
    );
    expect(
      screen.queryByRole('link', { name: 'Log Rotation' })
    ).not.toBeInTheDocument();
  });

  it('shows Auto-Absen & Guard navigation for regular users only', () => {
    setAuthUser({
      id: '8',
      email: 'member3@example.com',
      name: 'Regular User',
      role: 'user',
    });

    const { unmount } = renderWithProviders(
      <Shell>
        <div>Content</div>
      </Shell>
    );

    expect(
      screen.getByRole('link', { name: 'Auto-Absen & Guard' })
    ).toHaveAttribute('href', '/guard');
    unmount();

    setAuthUser({
      id: '9',
      email: 'admin3@example.com',
      name: 'Admin User',
      role: 'admin',
    });
    renderWithProviders(
      <Shell>
        <div>Content</div>
      </Shell>
    );
    expect(
      screen.queryByRole('link', { name: 'Auto-Absen & Guard' })
    ).not.toBeInTheDocument();
  });

  it('opens an accessible sidebar user footer popover with name, email, and sign out action', async () => {
    const logoutMock = vi.fn().mockResolvedValue(undefined);
    mockNavigate.mockClear();
    mockedUseAuth.mockReturnValue({
      user: {
        id: '10',
        email: 'ada@example.com',
        name: 'Ada Lovelace',
        role: 'user',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      },
      isAuthenticated: true,
      isLoading: false,
      error: null,
      isAdmin: false,
      isRegularUser: true,
      hasRole: (role) => role === 'user',
      checkAuth: vi.fn(),
      login: vi.fn(),
      logout: logoutMock,
      logoutAll: vi.fn(),
    });

    const { user } = renderWithProviders(
      <Shell>
        <div>Content</div>
      </Shell>
    );

    const footerBtn = screen.getByRole('button', {
      name: /ada lovelace/i,
    });
    expect(footerBtn).toHaveAttribute('aria-expanded', 'false');
    expect(footerBtn).toHaveAttribute('aria-haspopup', 'dialog');

    await user.click(footerBtn);

    expect(footerBtn).toHaveAttribute('aria-expanded', 'true');
    const popover = screen.getByRole('dialog', { name: /account menu/i });
    expect(within(popover).getByText('Ada Lovelace')).toBeInTheDocument();
    expect(within(popover).getByText('ada@example.com')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(
      screen.queryByRole('dialog', { name: /account menu/i })
    ).not.toBeInTheDocument();
    expect(footerBtn).toHaveAttribute('aria-expanded', 'false');
    expect(footerBtn).toHaveFocus();

    await user.click(footerBtn);
    const signOutBtn = within(
      screen.getByRole('dialog', { name: /account menu/i })
    ).getByRole('button', { name: /sign out/i });
    await user.click(signOutBtn);

    expect(logoutMock).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith({ to: '/login' });
  });
});
