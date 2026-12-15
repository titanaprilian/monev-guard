import { Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { z } from 'zod';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { api } from '@/lib/api';
import { UserDialogShell, useUserFormDialog } from './UserDialogShell';
import { UserRoleSelect } from './UserRoleSelect';

const addUserSchema = z.object({
  name: z.string().trim().min(1, 'Name is required.'),
  email: z.string().trim().email('Valid email is required.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  role: z.enum(['user', 'admin']),
});

type AddUserFormValues = z.infer<typeof addUserSchema>;

export interface AddUserDialogProps {
  onUserCreated: () => void | Promise<void>;
}

export function AddUserDialog({ onUserCreated }: AddUserDialogProps) {
  const {
    open,
    serverError,
    setServerError,
    form: {
      register,
      control,
      handleSubmit,
      formState: { errors, isSubmitting },
    },
    handleOpenChange,
    handleApiFailure,
    handleThrownError,
  } = useUserFormDialog<AddUserFormValues>({
    resolver: zodResolver(addUserSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
      role: 'user',
    },
    fallbackError: 'Failed to create user.',
  });

  const onSubmit = async (values: AddUserFormValues) => {
    setServerError(null);
    try {
      const res = await api.users.post({
        name: values.name,
        email: values.email,
        password: values.password,
        role: values.role,
      });

      if (res.error) {
        handleApiFailure(res.error);
        return;
      }

      toast.success(`User ${values.email} created.`);
      handleOpenChange(false);
      await onUserCreated();
    } catch (err: unknown) {
      handleThrownError(err);
    }
  };

  return (
    <UserDialogShell
      open={open}
      onOpenChange={handleOpenChange}
      triggerLabel="Add User"
      title="Add User"
      description="Create a new account and assign its access role."
      serverError={serverError}
      isSubmitting={isSubmitting}
      submitLabel="Create User"
      submittingLabel="Creating..."
      onSubmit={handleSubmit(onSubmit)}
    >
      <div className="space-y-1.5">
        <Label
          htmlFor="add-user-name"
          className="text-xs mono text-muted uppercase tracking-wide"
        >
          Name
        </Label>
        <Input
          id="add-user-name"
          type="text"
          placeholder="Jane Doe"
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? 'add-user-name-error' : undefined}
          {...register('name')}
        />
        {errors.name && (
          <p id="add-user-name-error" className="text-xs text-[var(--error)]">
            {errors.name.message}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label
          htmlFor="add-user-email"
          className="text-xs mono text-muted uppercase tracking-wide"
        >
          Email
        </Label>
        <Input
          id="add-user-email"
          type="email"
          placeholder="jane@example.com"
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? 'add-user-email-error' : undefined}
          {...register('email')}
        />
        {errors.email && (
          <p id="add-user-email-error" className="text-xs text-[var(--error)]">
            {errors.email.message}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label
          htmlFor="add-user-password"
          className="text-xs mono text-muted uppercase tracking-wide"
        >
          Password
        </Label>
        <PasswordInput
          id="add-user-password"
          placeholder="Minimum 8 characters"
          aria-invalid={Boolean(errors.password)}
          aria-describedby={
            errors.password ? 'add-user-password-error' : undefined
          }
          {...register('password')}
        />
        {errors.password && (
          <p
            id="add-user-password-error"
            className="text-xs text-[var(--error)]"
          >
            {errors.password.message}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label
          htmlFor="add-user-role"
          className="text-xs mono text-muted uppercase tracking-wide"
        >
          Role
        </Label>
        <Controller
          name="role"
          control={control}
          render={({ field }) => (
            <UserRoleSelect
              id="add-user-role"
              value={field.value}
              onValueChange={field.onChange}
              invalid={Boolean(errors.role)}
              describedBy={errors.role ? 'add-user-role-error' : undefined}
            />
          )}
        />
        {errors.role && (
          <p id="add-user-role-error" className="text-xs text-[var(--error)]">
            {errors.role.message}
          </p>
        )}
      </div>
    </UserDialogShell>
  );
}
