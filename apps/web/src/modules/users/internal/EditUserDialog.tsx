import { Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { z } from 'zod';
import type { User } from '@repo/contracts';
import { api } from '@/lib/api';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { UserDialogShell, useUserFormDialog } from './UserDialogShell';
import { UserRoleSelect } from './UserRoleSelect';

const editUserSchema = z.object({
  role: z.enum(['user', 'admin']),
  email: z.string().trim().email('Valid email is required.'),
  name: z.string().trim().min(1, 'Name is required.'),
});

type EditUserFormValues = z.infer<typeof editUserSchema>;

export interface EditUserDialogProps {
  user: Pick<User, 'id' | 'name' | 'email' | 'role'>;
  isSelf: boolean;
  onUserUpdated: () => void | Promise<void>;
}

export function EditUserDialog({
  user,
  isSelf,
  onUserUpdated,
}: EditUserDialogProps) {
  const {
    open,
    serverError,
    setServerError,
    form: {
      register,
      control,
      reset,
      handleSubmit,
      formState: { errors, isSubmitting },
    },
    handleOpenChange,
    handleApiFailure,
    handleThrownError,
  } = useUserFormDialog<EditUserFormValues>({
    resolver: zodResolver(editUserSchema),
    defaultValues: {
      name: user.name ?? '',
      email: user.email,
      role: user.role,
    },
    fallbackError: 'Failed to update user.',
  });

  const onDialogOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      reset({
        name: user.name ?? '',
        email: user.email,
        role: user.role,
      });
    }
    handleOpenChange(nextOpen);
  };

  const onSubmit = async (values: EditUserFormValues) => {
    setServerError(null);
    try {
      const res = await api.users[user.id]?.patch({
        name: values.name,
        email: values.email,
        role: isSelf ? user.role : values.role,
      });

      if (!res || res.error) {
        handleApiFailure(res?.error);
        return;
      }

      toast.success(`User ${values.email} updated.`);
      handleOpenChange(false);
      await onUserUpdated();
    } catch (err: unknown) {
      handleThrownError(err);
    }
  };

  const nameId = `edit-user-name-${user.id}`;
  const emailId = `edit-user-email-${user.id}`;
  const roleId = `edit-user-role-${user.id}`;

  return (
    <UserDialogShell
      open={open}
      onOpenChange={onDialogOpenChange}
      triggerLabel="Edit"
      triggerVariant="outline"
      title="Edit User"
      description={
        <>
          Update profile details or access role for{' '}
          <span className="font-medium text-fg mono">{user.email}</span>.
          Changing email or role revokes active sessions.
        </>
      }
      serverError={serverError}
      isSubmitting={isSubmitting}
      submitLabel="Save Changes"
      submittingLabel="Saving..."
      onSubmit={handleSubmit(onSubmit)}
    >
      <div className="space-y-1.5">
        <Label
          htmlFor={nameId}
          className="text-xs mono text-muted uppercase tracking-wide"
        >
          Name
        </Label>
        <Input
          id={nameId}
          type="text"
          placeholder="Jane Doe"
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? `${nameId}-error` : undefined}
          {...register('name')}
        />
        {errors.name && (
          <p id={`${nameId}-error`} className="text-xs text-[var(--error)]">
            {errors.name.message}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label
          htmlFor={emailId}
          className="text-xs mono text-muted uppercase tracking-wide"
        >
          Email
        </Label>
        <Input
          id={emailId}
          type="email"
          placeholder="jane@example.com"
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? `${emailId}-error` : undefined}
          {...register('email')}
        />
        {errors.email && (
          <p id={`${emailId}-error`} className="text-xs text-[var(--error)]">
            {errors.email.message}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label
          htmlFor={roleId}
          className="text-xs mono text-muted uppercase tracking-wide"
        >
          Role
        </Label>
        <Controller
          name="role"
          control={control}
          render={({ field }) => (
            <UserRoleSelect
              id={roleId}
              value={field.value}
              onValueChange={field.onChange}
              disabled={isSelf}
              invalid={Boolean(errors.role)}
              describedBy={
                isSelf
                  ? `${roleId}-hint`
                  : errors.role
                    ? `${roleId}-error`
                    : undefined
              }
            />
          )}
        />
        {errors.role && (
          <p id={`${roleId}-error`} className="text-xs text-[var(--error)]">
            {errors.role.message}
          </p>
        )}
        {isSelf && (
          <p id={`${roleId}-hint`} className="text-xs text-muted">
            You cannot change your own role.
          </p>
        )}
      </div>
    </UserDialogShell>
  );
}
