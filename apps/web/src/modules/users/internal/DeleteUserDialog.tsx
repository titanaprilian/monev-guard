import { useState } from 'react';
import { toast } from 'sonner';
import type { User } from '@repo/contracts';
import { api } from '@/lib/api';
import { UserDialogShell, useUserDialog } from './UserDialogShell';

export interface DeleteUserDialogProps {
  user: Pick<User, 'id' | 'name' | 'email'>;
  isSelf: boolean;
  onUserDeleted: () => void | Promise<void>;
}

export function DeleteUserDialog({
  user,
  isSelf,
  onUserDeleted,
}: DeleteUserDialogProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const {
    open,
    serverError,
    setServerError,
    handleOpenChange,
    handleApiFailure,
    handleThrownError,
  } = useUserDialog({
    fallbackError: 'Failed to delete user.',
  });

  const handleConfirm = async () => {
    setServerError(null);
    setIsDeleting(true);
    try {
      const res = await api.users[user.id]?.delete();
      if (!res || res.error) {
        handleApiFailure(res?.error);
        return;
      }

      toast.success(`User ${user.email} deleted.`);
      handleOpenChange(false);
      await onUserDeleted();
    } catch (err: unknown) {
      handleThrownError(err);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <UserDialogShell
      open={open}
      onOpenChange={handleOpenChange}
      triggerLabel="Delete"
      triggerVariant="destructive"
      triggerDisabled={isSelf}
      title="Delete User"
      description={
        <>
          This action is permanent and revokes active sessions for{' '}
          <span className="font-medium text-fg">{user.name || 'N/A'}</span> (
          <span className="mono text-fg">{user.email}</span>).
        </>
      }
      serverError={serverError}
      isSubmitting={isDeleting}
      submitLabel="Delete User"
      submittingLabel="Deleting..."
      submitVariant="destructive"
      onConfirm={() => void handleConfirm()}
    />
  );
}
