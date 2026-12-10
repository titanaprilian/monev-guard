import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '../store';
import { registerSchema, type RegisterSchema } from '../schema';
import {
  AuthErrorAlert,
  AuthField,
  AuthSwitchLink,
  useAuthFormState,
} from './AuthFormShared';

export interface RegisterFormProps {
  onSuccess?: () => void;
}

export function RegisterForm({ onSuccess }: RegisterFormProps) {
  const registerAuth = useAuthStore((state) => state.register);
  const { displayError, isLoadingState, submit } = useAuthFormState(
    registerAuth,
    onSuccess
  );

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterSchema>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
    },
  });

  const isPending = isSubmitting || isLoadingState;

  return (
    <div className="w-full max-w-sm">
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-fg">Create an account</h1>
        <p className="text-sm text-muted mt-1">
          Enter your details below to create your account.
        </p>
      </div>

      <div className="bg-card border border-c rounded-md p-6">
        <AuthErrorAlert message={displayError} />

        <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
          <AuthField
            id="register-name"
            label="Name"
            type="text"
            autoComplete="name"
            placeholder="Ada Lovelace"
            disabled={isPending}
            error={errors.name?.message}
            registration={register('name')}
          />

          <AuthField
            id="register-email"
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            disabled={isPending}
            error={errors.email?.message}
            registration={register('email')}
          />

          <AuthField
            id="register-password"
            label="Password"
            type="password"
            autoComplete="new-password"
            placeholder="••••••••"
            disabled={isPending}
            hint="At least 8 characters"
            error={errors.password?.message}
            registration={register('password')}
          />

          <Button type="submit" disabled={isPending} className="w-full">
            {isPending ? 'Creating account…' : 'Create account'}
          </Button>
        </form>
      </div>

      <AuthSwitchLink
        prompt="Already have an account?"
        linkText="Sign in"
        to="/login"
      />
    </div>
  );
}
