import { zodResolver } from '@hookform/resolvers/zod';
import type { User } from '@repo/contracts';
import { toast } from 'sonner';
import { z } from 'zod';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { api } from '@/lib/api';
import { UserDialogShell, useUserFormDialog } from './UserDialogShell';

const changePasswordSchema = z.object({
  password: z.string().min(8, 'Password must be at least 8 characters.'),
});

type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;

export interface ChangePasswordDialogProps {
  user: Pick<User, 'id' | 'name' | 'email'>;
}

export function ChangePasswordDialog({ user }: ChangePasswordDialogProps) {
  const {
    open,
    serverError,
    setServerError,
    form: {
      register,
      handleSubmit,
      formState: { errors, isSubmitting },
    },
    handleOpenChange,
    handleApiFailure,
    handleThrownError,
  } = useUserFormDialog<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { password: '' },
    fallbackError: 'Failed to update password.',
  });

  const onSubmit = async (values: ChangePasswordFormValues) => {
    setServerError(null);
    try {
      const res = await api.users[user.id]?.password.patch({
        password: values.password,
      });

      if (!res || res.error) {
        toast.error(handleApiFailure(res?.error));
        return;
      }

      toast.success(`Password updated for ${user.email}.`);
      handleOpenChange(false);
    } catch (err: unknown) {
      toast.error(handleThrownError(err));
    }
  };

  const inputId = `change-password-${user.id}`;
  const errorId = `change-password-error-${user.id}`;

  return (
    <UserDialogShell
      open={open}
      onOpenChange={handleOpenChange}
      triggerLabel="Change Password"
      triggerVariant="outline"
      title="Change Password"
      description={
        <>
          Set a new password for{' '}
          <span className="font-medium text-fg">
            {user.name ? `${user.name} (${user.email})` : user.email}
          </span>
          . Active sessions will be invalidated and any login lockout cleared.
        </>
      }
      serverError={serverError}
      isSubmitting={isSubmitting}
      submitLabel="Update Password"
      submittingLabel="Updating..."
      onSubmit={handleSubmit(onSubmit)}
    >
      <div className="space-y-1.5">
        <Label
          htmlFor={inputId}
          className="text-xs mono text-muted uppercase tracking-wide"
        >
          New Password
        </Label>
        <PasswordInput
          id={inputId}
          placeholder="Minimum 8 characters"
          aria-invalid={Boolean(errors.password)}
          aria-describedby={errors.password ? errorId : undefined}
          {...register('password')}
        />
        {errors.password && (
          <p id={errorId} className="text-xs text-[var(--error)]">
            {errors.password.message}
          </p>
        )}
      </div>
    </UserDialogShell>
  );
}
