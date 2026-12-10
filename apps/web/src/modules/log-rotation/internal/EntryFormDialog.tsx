import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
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
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { extractApiErrorMessage } from '@/lib/api-error';

const entrySchema = z.object({
  activityLog: z.string().trim().min(1, 'Activity log is required.'),
  lessonLearned: z.string().trim().min(1, 'Lesson learned is required.'),
  obstacles: z.string().trim().min(1, 'Obstacles are required.'),
});

type EntryFormValues = z.infer<typeof entrySchema>;

const FIELDS: ReadonlyArray<{
  name: keyof EntryFormValues;
  label: string;
}> = [
  { name: 'activityLog', label: 'Activity log' },
  { name: 'lessonLearned', label: 'Lesson learned' },
  { name: 'obstacles', label: 'Obstacles' },
];

export interface EntryFormDialogProps {
  entry?: LogRotationEntry;
  onSaved: () => void | Promise<void>;
}

export function EntryFormDialog({ entry, onSaved }: EntryFormDialogProps) {
  const isEdit = Boolean(entry);
  const idPrefix = entry ? `edit-entry-${entry.id}` : 'add-entry';
  const defaults: EntryFormValues = {
    activityLog: entry?.activityLog ?? '',
    lessonLearned: entry?.lessonLearned ?? '',
    obstacles: entry?.obstacles ?? '',
  };
  const [open, setOpen] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<EntryFormValues>({
    resolver: zodResolver(entrySchema),
    defaultValues: defaults,
  });

  const handleOpenChange = (nextOpen: boolean) => {
    if (isSubmitting && !nextOpen) {
      return;
    }
    setOpen(nextOpen);
    setServerError(null);
    reset(defaults);
  };

  const onSubmit = async (values: EntryFormValues) => {
    setServerError(null);
    const fallback = isEdit
      ? 'Failed to update entry.'
      : 'Failed to create entry.';
    try {
      const res = entry
        ? await api['log-rotations'][entry.id]?.patch(values)
        : await api['log-rotations'].post(values);
      if (!res || res.error) {
        setServerError(extractApiErrorMessage(res?.error, fallback));
        return;
      }
      toast.success(isEdit ? 'Entry updated.' : 'Entry added to queue.');
      setOpen(false);
      reset(values);
      await onSaved();
    } catch (err: unknown) {
      setServerError(
        err instanceof Error && err.message ? err.message : fallback
      );
    }
  };

  const title = isEdit ? 'Edit Entry' : 'Add Entry';
  const fields = FIELDS.map(({ name, label }) => (
    <div key={name} className="space-y-1.5">
      <Label htmlFor={`${idPrefix}-${name}`}>{label}</Label>
      <textarea
        id={`${idPrefix}-${name}`}
        rows={3}
        aria-invalid={Boolean(errors[name])}
        aria-describedby={
          errors[name] ? `${idPrefix}-${name}-error` : undefined
        }
        className="flex w-full rounded border border-c bg-card px-3 py-2 text-sm text-fg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--card)]"
        {...register(name)}
      />
      {errors[name] && (
        <p
          id={`${idPrefix}-${name}-error`}
          className="text-xs text-[var(--error)]"
        >
          {errors[name]?.message}
        </p>
      )}
    </div>
  ));

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant={isEdit ? 'outline' : 'default'}
          size="sm"
        >
          {isEdit ? 'Edit' : 'Add Entry'}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'Update the logbook text for this entry.'
              : 'Add a logbook entry to the end of your queue.'}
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
          {fields}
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
              {isSubmitting
                ? 'Saving...'
                : isEdit
                  ? 'Save Changes'
                  : 'Add to Queue'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
