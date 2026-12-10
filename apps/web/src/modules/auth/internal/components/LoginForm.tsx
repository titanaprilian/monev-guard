import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '../store';
import { loginSchema, type LoginSchema } from '../schema';
import {
  AuthErrorAlert,
  AuthField,
  AuthSwitchLink,
  useAuthFormState,
} from './AuthFormShared';

export interface LoginFormProps {
  onSuccess?: () => void;
}

export function LoginForm({ onSuccess }: LoginFormProps) {
  const login = useAuthStore((state) => state.login);
  const { displayError, isLoadingState, submit } = useAuthFormState(
    login,
    onSuccess
  );

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginSchema>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const isPending = isSubmitting || isLoadingState;

  return (
    <div className="w-full max-w-sm">
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-fg">Access your workspace</h1>
        <p className="text-sm text-muted mt-1">
          Sign in with your account credentials.
        </p>
      </div>

      <div className="bg-card border border-c rounded-md p-6">
        <AuthErrorAlert message={displayError} />

        <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
          <AuthField
            id="login-email"
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            disabled={isPending}
            error={errors.email?.message}
            registration={register('email')}
          />

          <AuthField
            id="login-password"
            label="Password"
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            disabled={isPending}
            error={errors.password?.message}
            registration={register('password')}
          />

          <Button type="submit" disabled={isPending} className="w-full">
            {isPending ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>
      </div>

      <AuthSwitchLink
        prompt="Don't have an account?"
        linkText="Create account"
        to="/register"
      />
    </div>
  );
}
