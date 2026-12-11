import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import {
  MAX_LOG_ROTATION_BULK_ENTRIES,
  MIN_LOG_ROTATION_FIELD_LENGTH,
  type LogRotationFields,
} from '@repo/contracts';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { extractApiErrorMessage } from '@/lib/api-error';
import { LogbookDialog } from './LogbookDialog';
import { LogbookTextarea } from './LogbookTextarea';

const IMPORT_FALLBACK = 'Failed to import entries.';

type ParseResult = { entries: LogRotationFields[] } | { error: string };

function textValue(
  source: Record<string, unknown>,
  camelKey: string,
  snakeKey: string
): string {
  const value = source[camelKey] ?? source[snakeKey];
  return typeof value === 'string' ? value : '';
}

type FieldResult = { value: string } | { error: string };

function fieldValue(
  source: Record<string, unknown>,
  camelKey: string,
  snakeKey: string,
  index: number
): FieldResult {
  const value = textValue(source, camelKey, snakeKey);
  if (!value.trim()) {
    return { error: `Entry ${index + 1}: ${camelKey} is required.` };
  }
  if (value.length < MIN_LOG_ROTATION_FIELD_LENGTH) {
    return {
      error: `Entry ${index + 1}: ${camelKey} must be at least ${MIN_LOG_ROTATION_FIELD_LENGTH} characters.`,
    };
  }
  return { value };
}

function parseEntry(
  source: Record<string, unknown>,
  index: number
): LogRotationFields | string {
  const activityLog = fieldValue(source, 'activityLog', 'activity_log', index);
  if ('error' in activityLog) return activityLog.error;
  const lessonLearned = fieldValue(
    source,
    'lessonLearned',
    'lesson_learned',
    index
  );
  if ('error' in lessonLearned) return lessonLearned.error;
  const obstacles = fieldValue(source, 'obstacles', 'obstacles', index);
  if ('error' in obstacles) return obstacles.error;
  return {
    activityLog: activityLog.value,
    lessonLearned: lessonLearned.value,
    obstacles: obstacles.value,
  };
}

function parseEntries(raw: string): ParseResult {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { error: 'Invalid JSON: could not parse the pasted text.' };
  }
  if (!Array.isArray(value)) {
    return { error: 'Invalid JSON: expected an array of entries.' };
  }
  if (value.length === 0) {
    return { error: 'At least one entry is required.' };
  }
  if (value.length > MAX_LOG_ROTATION_BULK_ENTRIES) {
    return {
      error: `Import at most ${MAX_LOG_ROTATION_BULK_ENTRIES} entries at a time.`,
    };
  }

  const entries: LogRotationFields[] = [];
  for (const [index, item] of value.entries()) {
    const source: Record<string, unknown> =
      typeof item === 'object' && item !== null
        ? (item as Record<string, unknown>)
        : {};
    const entry = parseEntry(source, index);
    if (typeof entry === 'string') {
      return { error: entry };
    }
    entries.push(entry);
  }
  return { entries };
}

function importedCount(payload: unknown, fallback: number): number {
  const data = (payload as { data?: unknown } | null | undefined)?.data;
  return Array.isArray(data) ? data.length : fallback;
}

export interface ImportJsonDialogProps {
  onImported: () => void | Promise<void>;
}

export function ImportJsonDialog({ onImported }: ImportJsonDialogProps) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    if (isSubmitting && !nextOpen) {
      return;
    }
    setOpen(nextOpen);
    setError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const parsed = parseEntries(text);
    if ('error' in parsed) {
      setError(parsed.error);
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await api['log-rotations'].bulk.post({
        entries: parsed.entries,
      });
      if (!res || res.error) {
        setError(extractApiErrorMessage(res?.error, IMPORT_FALLBACK));
        return;
      }
      const count = importedCount(res.data, parsed.entries.length);
      toast.success(`Imported ${count} ${count === 1 ? 'entry' : 'entries'}.`);
      setOpen(false);
      setText('');
      await onImported();
    } catch (err) {
      setError(
        err instanceof Error && err.message ? err.message : IMPORT_FALLBACK
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <LogbookDialog
      trigger={
        <Button type="button" variant="outline" size="sm">
          Import JSON
        </Button>
      }
      title="Import JSON"
      description="Paste a JSON array of entries to append them to your queue."
      submitLabel="Import Entries"
      pendingLabel="Importing..."
      error={error}
      isSubmitting={isSubmitting}
      open={open}
      onOpenChange={handleOpenChange}
      onSubmit={handleSubmit}
    >
      <LogbookTextarea
        id="import-json-entries"
        label="JSON entries"
        rows={8}
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder='[{"activityLog":"...","lessonLearned":"...","obstacles":"..."}]'
        className="font-mono text-xs"
      />
    </LogbookDialog>
  );
}
