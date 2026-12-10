import React from 'react';
import { useNavigate } from '@tanstack/react-router';
import type { UseFormRegisterReturn } from 'react-hook-form';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { useAuthStore } from '../store';

export function useAuthFormState<T>(
  action: (values: T) => Promise<boolean>,
  onSuccess?: () => void
) {
  const navigate = useNavigate();
  const authError = useAuthStore((state) => state.error);
  const isLoadingState = useAuthStore((state) => state.isLoading);
  const [localError, setLocalError] = React.useState<string | null>(null);

  const submit = async (values: T) => {
    setLocalError(null);
    const success = await action(values);
    if (!success) {
      return;
    }
    if (onSuccess) {
      onSuccess();
    } else {
      navigate({ to: '/' });
    }
  };

  return {
    displayError: localError || authError,
    isLoadingState,
    submit,
  };
}

export function AuthErrorAlert({ message }: { message: string | null }) {
  if (!message) {
    return null;
  }

  return (
    <div
      role="alert"
      className="mb-4 rounded border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-600 dark:text-red-400"
    >
      {message}
    </div>
  );
}

export interface AuthFieldProps {
  id: string;
  label: string;
  type: 'text' | 'email' | 'password';
  autoComplete: string;
  placeholder: string;
  disabled?: boolean;
  error?: string;
  hint?: string;
  registration: UseFormRegisterReturn;
}

export function AuthField({
  id,
  label,
  type,
  autoComplete,
  placeholder,
  disabled,
  error,
  hint,
  registration,
}: AuthFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  const fieldProps = {
    id,
    autoComplete,
    placeholder,
    disabled,
    'aria-invalid': Boolean(error),
    'aria-describedby': describedBy,
    className: 'mono',
    ...registration,
  };

  return (
    <div>
      <Label
        htmlFor={id}
        className="block text-xs mono text-muted mb-1.5 uppercase tracking-wide"
      >
        {label}
      </Label>
      {type === 'password' ? (
        <PasswordInput {...fieldProps} />
      ) : (
        <Input type={type} {...fieldProps} />
      )}
      {hint && (
        <p id={hintId} className="mt-1.5 text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="mt-1 text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
