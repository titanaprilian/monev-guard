import { useState } from 'react';
import { toast } from 'sonner';
import type { LogRotationEntry } from '@repo/contracts';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { extractApiErrorMessage } from '@/lib/api-error';
import { DeleteEntryDialog } from './DeleteEntryDialog';
import { EntryFormDialog } from './EntryFormDialog';

function formatUsedAt(value: Date | string | null): string {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) {
    return 'N/A';
  }
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export interface EntryRowProps {
  entry: LogRotationEntry;
  queueLabel?: string;
  onChanged: () => void | Promise<void>;
}

export function EntryRow({ entry, queueLabel, onChanged }: EntryRowProps) {
  const [isResetting, setIsResetting] = useState(false);

  const handleReset = async () => {
    setIsResetting(true);
    const fallback = 'Failed to reset entry.';
    try {
      const res = await api['log-rotations'][entry.id]?.patch({ used: false });
      if (!res || res.error) {
        toast.error(extractApiErrorMessage(res?.error, fallback));
        return;
      }
      toast.success('Entry moved back to queue.');
      await onChanged();
    } catch (err: unknown) {
      toast.error(err instanceof Error && err.message ? err.message : fallback);
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <li className="px-4 py-3 flex flex-col gap-3 sm:flex-row sm:justify-between">
      <div className="space-y-1.5 min-w-0 text-sm">
        <div className="flex items-center gap-2">
          {queueLabel && (
            <span className="inline-flex px-2 py-0.5 rounded text-xs font-medium mono bg-primary text-primary-fg">
              {queueLabel}
            </span>
          )}
          {entry.used && (
            <span className="text-xs mono text-muted">
              Used {formatUsedAt(entry.usedAt)}
            </span>
          )}
        </div>
        <p className="text-fg font-medium">{entry.activityLog}</p>
        <p className="text-muted">
          <span className="mono text-xs uppercase tracking-wide">Lesson </span>
          {entry.lessonLearned}
        </p>
        <p className="text-muted">
          <span className="mono text-xs uppercase tracking-wide">
            Obstacles{' '}
          </span>
          {entry.obstacles}
        </p>
      </div>
      <div className="inline-flex items-start gap-2 shrink-0">
        {entry.used && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleReset()}
            disabled={isResetting}
          >
            Reset to Queue
          </Button>
        )}
        <EntryFormDialog entry={entry} onSaved={onChanged} />
        <DeleteEntryDialog entry={entry} onDeleted={onChanged} />
      </div>
    </li>
  );
}
