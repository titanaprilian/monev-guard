import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  MIN_LOG_ROTATION_FIELD_LENGTH,
  type LogRotationEntry,
} from '@repo/contracts';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { extractApiErrorMessage } from '@/lib/api-error';
import { LogbookDialog } from './LogbookDialog';
import { LogbookTextarea } from './LogbookTextarea';

const minMessage = (label: string) =>
  `${label} must be at least ${MIN_LOG_ROTATION_FIELD_LENGTH} characters.`;

const entrySchema = z.object({
  activityLog: z
    .string()
    .trim()
    .min(1, 'Activity log is required.')
    .min(MIN_LOG_ROTATION_FIELD_LENGTH, minMessage('Activity log')),
  lessonLearned: z
    .string()
    .trim()
    .min(1, 'Lesson learned is required.')
    .min(MIN_LOG_ROTATION_FIELD_LENGTH, minMessage('Lesson learned')),
  obstacles: z
    .string()
    .trim()
    .min(1, 'Obstacles are required.')
    .min(MIN_LOG_ROTATION_FIELD_LENGTH, minMessage('Obstacles')),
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
    watch,
    formState: { errors, isSubmitting },
  } = useForm<EntryFormValues>({
    resolver: zodResolver(entrySchema),
    defaultValues: defaults,
  });
  const values = watch();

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

  const fields = FIELDS.map(({ name, label }) => (
    <LogbookTextarea
      key={name}
      id={`${idPrefix}-${name}`}
      label={label}
      error={errors[name]?.message}
      counter={{
        current: (values[name] ?? '').trim().length,
        minimum: MIN_LOG_ROTATION_FIELD_LENGTH,
      }}
      {...register(name)}
    />
  ));

  return (
    <LogbookDialog
      trigger={
        <Button
          type="button"
          variant={isEdit ? 'outline' : 'default'}
          size="sm"
        >
          {isEdit ? 'Edit' : 'Add Entry'}
        </Button>
      }
      title={isEdit ? 'Edit Entry' : 'Add Entry'}
      description={
        isEdit
          ? 'Update the logbook text for this entry.'
          : 'Add a logbook entry to the end of your queue.'
      }
      submitLabel={isEdit ? 'Save Changes' : 'Add to Queue'}
      pendingLabel="Saving..."
      error={serverError}
      isSubmitting={isSubmitting}
      open={open}
      onOpenChange={handleOpenChange}
      onSubmit={handleSubmit(onSubmit)}
    >
      {fields}
    </LogbookDialog>
  );
}
