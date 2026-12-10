import { loginSchema } from '@/modules/auth/internal/schema';
import { LoginForm } from '@/modules/auth/internal/components/LoginForm';
import { useAuthStore } from '@/modules/auth/internal/store';
import { renderWithProviders, screen } from '../../utils';
import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    className,
    ...props
  }: {
    children: React.ReactNode;
    to: string;
    className?: string;
    [key: string]: unknown;
  }) => (
    <a href={to} className={className} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}));

describe('loginSchema', () => {
  it('validates required fields email and password', () => {
    const result = loginSchema.safeParse({ email: '', password: '' });
    expect(result.success).toBe(false);
  });

  it('validates email format', () => {
    const result = loginSchema.safeParse({
      email: 'invalid-email',
      password: 'secretpassword',
    });
    expect(result.success).toBe(false);
  });

  it('accepts valid email and password without dead rememberThisDevice field', () => {
    const result = loginSchema.safeParse({
      email: 'user@example.com',
      password: 'secretpassword',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({
        email: 'user@example.com',
        password: 'secretpassword',
      });
    }
  });
});

describe('LoginForm component', () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,
    });
  });

  it('renders plain operational copy, shared inputs, and real link to register without dead controls', () => {
    renderWithProviders(<LoginForm />);

    const emailInput = screen.getByLabelText(/email/i);
    const passwordInput = screen.getByLabelText(/^password$/i);

    expect(emailInput).toHaveAttribute('autocomplete', 'email');
    expect(emailInput).toHaveAttribute('aria-invalid', 'false');
    expect(passwordInput).toHaveAttribute('autocomplete', 'current-password');
    expect(passwordInput).toHaveAttribute('aria-invalid', 'false');

    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByText(/forgot\?/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/\$ auth login/i)).not.toBeInTheDocument();

    expect(
      screen.queryByRole('link', { name: /create account/i })
    ).not.toBeInTheDocument();
    expect(document.querySelectorAll('a[href="#"]').length).toBe(0);
  });

  it('links inline validation errors with aria-invalid and aria-describedby', async () => {
    const { user } = renderWithProviders(<LoginForm />);

    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    const emailError = await screen.findByText('Email is required');
    const passwordError = await screen.findByText('Password is required');

    const emailInput = screen.getByLabelText(/email/i);
    const passwordInput = screen.getByLabelText(/^password$/i);

    expect(emailInput).toHaveAttribute('aria-invalid', 'true');
    expect(emailInput).toHaveAttribute('aria-describedby', emailError.id);
    expect(passwordInput).toHaveAttribute('aria-invalid', 'true');
    expect(passwordInput).toHaveAttribute('aria-describedby', passwordError.id);
  });

  it('submits credentials and preserves entered values on auth error', async () => {
    const loginSpy = vi.fn().mockImplementation(async () => {
      useAuthStore.setState({ error: 'Invalid email or password' });
      return false;
    });
    useAuthStore.setState({ login: loginSpy });

    const { user } = renderWithProviders(<LoginForm />);

    const emailInput = screen.getByLabelText(/email/i);
    const passwordInput = screen.getByLabelText(/^password$/i);

    await user.type(emailInput, 'dev@company.com');
    await user.type(passwordInput, 'wrongPassword123');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(loginSpy).toHaveBeenCalledWith({
      email: 'dev@company.com',
      password: 'wrongPassword123',
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Invalid email or password'
    );
    expect(emailInput).toHaveValue('dev@company.com');
    expect(passwordInput).toHaveValue('wrongPassword123');
  });

  it('invokes onSuccess callback on successful login', async () => {
    const loginSpy = vi.fn().mockResolvedValue(true);
    const onSuccess = vi.fn();
    useAuthStore.setState({ login: loginSpy });

    const { user } = renderWithProviders(<LoginForm onSuccess={onSuccess} />);

    await user.type(screen.getByLabelText(/email/i), 'dev@company.com');
    await user.type(screen.getByLabelText(/^password$/i), 'validPassword123');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it('toggles password visibility without submitting the form', async () => {
    const loginSpy = vi.fn().mockResolvedValue(true);
    useAuthStore.setState({ login: loginSpy });

    const { user } = renderWithProviders(<LoginForm />);

    const passwordInput = screen.getByLabelText(/^password$/i);
    expect(passwordInput).toHaveAttribute('type', 'password');

    const showButton = screen.getByRole('button', { name: 'Show password' });
    expect(showButton).toHaveAttribute('aria-pressed', 'false');

    await user.click(showButton);

    expect(passwordInput).toHaveAttribute('type', 'text');
    expect(loginSpy).not.toHaveBeenCalled();

    const hideButton = screen.getByRole('button', { name: 'Hide password' });
    expect(hideButton).toHaveAttribute('aria-pressed', 'true');

    await user.click(hideButton);

    expect(passwordInput).toHaveAttribute('type', 'password');
    expect(
      screen.getByRole('button', { name: 'Show password' })
    ).toHaveAttribute('aria-pressed', 'false');
  });
});
