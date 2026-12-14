import { useState } from 'react';
import { toast } from 'sonner';
import type { LogRotationEntry } from '@repo/contracts';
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
import { api } from '@/lib/api';
import { extractApiErrorMessage } from '@/lib/api-error';

export interface DeleteEntryDialogProps {
  entry: LogRotationEntry;
  onDeleted: () => void | Promise<void>;
}

export function DeleteEntryDialog({
  entry,
  onDeleted,
}: DeleteEntryDialogProps) {
  const [open, setOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const handleOpenChange = (nextOpen: boolean) => {
    if (isDeleting && !nextOpen) {
      return;
    }
    setOpen(nextOpen);
    setServerError(null);
  };

  const handleConfirm = async () => {
    setServerError(null);
    setIsDeleting(true);
    const fallback = 'Failed to delete entry.';
    try {
      const res = await api['log-rotations'][entry.id]?.delete();
      if (!res || res.error) {
        setServerError(extractApiErrorMessage(res?.error, fallback));
        return;
      }
      toast.success('Entry deleted.');
      setOpen(false);
      await onDeleted();
    } catch (err: unknown) {
      setServerError(
        err instanceof Error && err.message ? err.message : fallback
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" variant="destructive" size="sm">
          Delete
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete Entry</DialogTitle>
          <DialogDescription>
            This action is permanent. The entry “{entry.activityLog}” will be
            removed from your logbook.
          </DialogDescription>
        </DialogHeader>
        {serverError && (
          <div
            role="alert"
            className="rounded-control border border-[var(--error)] bg-panel px-3 py-2 shadow-sm text-xs text-[var(--error)]"
          >
            {serverError}
          </div>
        )}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={isDeleting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => void handleConfirm()}
            disabled={isDeleting}
          >
            {isDeleting ? 'Deleting...' : 'Delete Entry'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
