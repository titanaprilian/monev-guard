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

const fieldSchema = (label: string) =>
  z
    .string()
    .refine((value) => value.trim().length > 0, `${label} is required.`)
    .min(MIN_LOG_ROTATION_FIELD_LENGTH, minMessage(label));

const entrySchema = z.object({
  activityLog: fieldSchema('Activity log'),
  lessonLearned: fieldSchema('Lesson learned'),
  obstacles: fieldSchema('Obstacles'),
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
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting, isDirty, touchedFields, isSubmitted },
  } = useForm<EntryFormValues>({
    resolver: zodResolver(entrySchema),
    defaultValues: defaults,
  });
  const values = watch();

  const closeDialog = () => {
    setConfirmDiscard(false);
    setOpen(false);
    setServerError(null);
    reset(defaults);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setConfirmDiscard(false);
      setServerError(null);
      reset(defaults);
      setOpen(true);
      return;
    }
    if (isSubmitting) {
      return;
    }
    if (isDirty && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    closeDialog();
  };

  const onSubmit = async (values: EntryFormValues) => {
    setConfirmDiscard(false);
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
        current: (values[name] ?? '').length,
        minimum: MIN_LOG_ROTATION_FIELD_LENGTH,
      }}
      showCounterError={Boolean(
        touchedFields[name] || isSubmitted || errors[name]
      )}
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
      {confirmDiscard && (
        <div
          role="alert"
          className="rounded-sheet border border-[var(--warning)] bg-panel px-3 py-2.5 shadow-sm space-y-2 text-xs"
        >
          <p className="font-medium text-fg">Discard unsaved changes?</p>
          <p className="text-muted">
            You have unsaved edits in this entry. Closing now will lose your
            text.
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmDiscard(false)}
            >
              Keep Editing
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={closeDialog}
            >
              Discard Changes
            </Button>
          </div>
        </div>
      )}
    </LogbookDialog>
  );
}
