import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';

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

function extractApiErrorMessage(err: unknown): string {
  if (typeof err === 'object' && err !== null) {
    const record = err as Record<string, unknown>;
    const nestedValue = record.value as Record<string, unknown> | undefined;
    const nestedError =
      (nestedValue?.error as Record<string, unknown> | undefined) ??
      (record.error as Record<string, unknown> | undefined);
    if (typeof nestedError?.message === 'string' && nestedError.message) {
      return nestedError.message;
    }
    if (typeof record.message === 'string' && record.message) {
      return record.message;
    }
  }
  return 'Failed to create user.';
}

export function AddUserDialog({ onUserCreated }: AddUserDialogProps) {
  const [open, setOpen] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AddUserFormValues>({
    resolver: zodResolver(addUserSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
      role: 'user',
    },
  });

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setServerError(null);
      reset();
    }
  };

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
        setServerError(extractApiErrorMessage(res.error));
        return;
      }

      toast.success(`User ${values.email} created.`);
      handleOpenChange(false);
      await onUserCreated();
    } catch (err: unknown) {
      setServerError(
        err instanceof Error && err.message
          ? err.message
          : 'Failed to create user.'
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" size="sm">
          Add User
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add User</DialogTitle>
          <DialogDescription>
            Create a new account and assign its access role.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4"
          noValidate
        >
          {serverError && (
            <div
              role="alert"
              className="rounded border border-[var(--error)] bg-panel px-3 py-2 text-xs text-[var(--error)]"
            >
              {serverError}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="add-user-name">Name</Label>
            <Input
              id="add-user-name"
              type="text"
              placeholder="Jane Doe"
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'add-user-name-error' : undefined}
              {...register('name')}
            />
            {errors.name && (
              <p
                id="add-user-name-error"
                className="text-xs text-[var(--error)]"
              >
                {errors.name.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="add-user-email">Email</Label>
            <Input
              id="add-user-email"
              type="email"
              placeholder="jane@example.com"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={
                errors.email ? 'add-user-email-error' : undefined
              }
              {...register('email')}
            />
            {errors.email && (
              <p
                id="add-user-email-error"
                className="text-xs text-[var(--error)]"
              >
                {errors.email.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="add-user-password">Password</Label>
            <Input
              id="add-user-password"
              type="password"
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
            <Label htmlFor="add-user-role">Role</Label>
            <select
              id="add-user-role"
              className="flex h-9 w-full rounded border border-c bg-card px-3 py-1 text-sm text-fg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--card)]"
              {...register('role')}
            >
              <option value="user">user</option>
              <option value="admin">admin</option>
            </select>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Creating...' : 'Create User'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
