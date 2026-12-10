import { registerSchema } from '@/modules/auth/internal/schema';
import { RegisterForm } from '@/modules/auth/internal/components/RegisterForm';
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

describe('registerSchema', () => {
  it('validates required name, email, and minimum 8-character password', () => {
    const emptyResult = registerSchema.safeParse({
      name: '',
      email: '',
      password: '',
    });
    expect(emptyResult.success).toBe(false);

    const shortPasswordResult = registerSchema.safeParse({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      password: 'short',
    });
    expect(shortPasswordResult.success).toBe(false);

    const validResult = registerSchema.safeParse({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      password: 'StrongPassword123',
    });
    expect(validResult.success).toBe(true);
  });
});

describe('RegisterForm component', () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,
    });
  });

  it('renders upfront password requirements, accessible attributes, and link to login', () => {
    renderWithProviders(<RegisterForm />);

    const nameInput = screen.getByLabelText(/name/i);
    const emailInput = screen.getByLabelText(/email/i);
    const passwordInput = screen.getByLabelText(/password/i);
    const passwordHint = screen.getByText('At least 8 characters');

    expect(passwordHint).toBeInTheDocument();
    expect(nameInput).toHaveAttribute('autocomplete', 'name');
    expect(nameInput).toHaveAttribute('aria-invalid', 'false');
    expect(emailInput).toHaveAttribute('autocomplete', 'email');
    expect(emailInput).toHaveAttribute('aria-invalid', 'false');
    expect(passwordInput).toHaveAttribute('autocomplete', 'new-password');
    expect(passwordInput).toHaveAttribute('aria-invalid', 'false');
    expect(passwordInput).toHaveAttribute('aria-describedby', passwordHint.id);

    expect(
      screen.getByRole('button', { name: 'Create account' })
    ).toBeInTheDocument();

    const loginLink = screen.getByRole('link', { name: /sign in/i });
    expect(loginLink).toHaveAttribute('href', '/login');
    expect(document.querySelectorAll('a[href="#"]').length).toBe(0);
  });

  it('links inline validation errors with aria-invalid and aria-describedby', async () => {
    const { user } = renderWithProviders(<RegisterForm />);

    await user.click(screen.getByRole('button', { name: 'Create account' }));

    const nameError = await screen.findByText('Name is required');
    const emailError = await screen.findByText('Email is required');
    const passwordError = await screen.findByText(
      'Password must be at least 8 characters'
    );
    const passwordHint = screen.getByText('At least 8 characters');

    expect(screen.getByLabelText(/name/i)).toHaveAttribute(
      'aria-invalid',
      'true'
    );
    expect(screen.getByLabelText(/name/i)).toHaveAttribute(
      'aria-describedby',
      nameError.id
    );
    expect(screen.getByLabelText(/email/i)).toHaveAttribute(
      'aria-invalid',
      'true'
    );
    expect(screen.getByLabelText(/email/i)).toHaveAttribute(
      'aria-describedby',
      emailError.id
    );
    expect(screen.getByLabelText(/password/i)).toHaveAttribute(
      'aria-invalid',
      'true'
    );
    expect(screen.getByLabelText(/password/i)).toHaveAttribute(
      'aria-describedby',
      `${passwordHint.id} ${passwordError.id}`
    );
  });

  it('submits registration and preserves entered values on error', async () => {
    const registerSpy = vi.fn().mockImplementation(async () => {
      useAuthStore.setState({ error: 'Email already registered' });
      return false;
    });
    useAuthStore.setState({ register: registerSpy });

    const { user } = renderWithProviders(<RegisterForm />);

    const nameInput = screen.getByLabelText(/name/i);
    const emailInput = screen.getByLabelText(/email/i);
    const passwordInput = screen.getByLabelText(/password/i);

    await user.type(nameInput, 'Ada Lovelace');
    await user.type(emailInput, 'ada@example.com');
    await user.type(passwordInput, 'StrongPassword123');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(registerSpy).toHaveBeenCalledWith({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      password: 'StrongPassword123',
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Email already registered'
    );
    expect(nameInput).toHaveValue('Ada Lovelace');
    expect(emailInput).toHaveValue('ada@example.com');
    expect(passwordInput).toHaveValue('StrongPassword123');
  });
});
