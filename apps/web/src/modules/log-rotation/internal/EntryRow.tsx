import { useState, type ButtonHTMLAttributes, type CSSProperties } from 'react';
import { GripVertical } from 'lucide-react';
import { toast } from 'sonner';
import type { LogRotationEntry } from '@repo/contracts';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { extractApiErrorMessage } from '@/lib/api-error';
import { cn } from '@/lib/utils';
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
    timeZone: 'Asia/Jakarta',
  });
}

export interface EntryRowProps {
  entry: LogRotationEntry;
  queueLabel?: string;
  onChanged: () => void | Promise<void>;
  rowRef?: (node: HTMLLIElement | null) => void;
  rowStyle?: CSSProperties;
  isDragging?: boolean;
  dragHandleProps?: ButtonHTMLAttributes<HTMLButtonElement>;
}

export function EntryRow({
  entry,
  queueLabel,
  onChanged,
  rowRef,
  rowStyle,
  isDragging = false,
  dragHandleProps,
}: EntryRowProps) {
  const [isResetting, setIsResetting] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const isNext = queueLabel === '#1 Next';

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

  if (entry.used) {
    const detailsId = `used-entry-${entry.id}-details`;
    return (
      <li
        ref={rowRef}
        style={rowStyle}
        className={cn(
          'px-4 py-3 flex flex-col gap-3 bg-card hover-bg transition-colors',
          isDragging && 'opacity-70 bg-[var(--panel)]'
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs mono tabular-nums text-muted">
            Used {formatUsedAt(entry.usedAt)}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={expanded}
            aria-controls={detailsId}
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? 'Hide details' : 'Details'}
          </Button>
        </div>
        <div className="min-w-0">
          {expanded ? (
            <div id={detailsId} className="space-y-1.5 text-sm">
              <p className="text-fg font-medium">{entry.activityLog}</p>
              <p className="text-muted">
                <span className="mono text-xs uppercase tracking-wide">
                  Lesson{' '}
                </span>
                {entry.lessonLearned}
              </p>
              <p className="text-muted">
                <span className="mono text-xs uppercase tracking-wide">
                  Obstacles{' '}
                </span>
                {entry.obstacles}
              </p>
            </div>
          ) : (
            <p className="text-fg font-medium line-clamp-2">
              {entry.activityLog}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleReset()}
            disabled={isResetting}
          >
            Reset to Queue
          </Button>
          <EntryFormDialog entry={entry} onSaved={onChanged} />
          <DeleteEntryDialog entry={entry} onDeleted={onChanged} />
        </div>
      </li>
    );
  }

  return (
    <li
      ref={rowRef}
      style={rowStyle}
      className={cn(
        'rounded-sheet border bg-card px-4 py-3 shadow-sheet sheet-lift flex flex-col gap-3 sm:flex-row sm:justify-between',
        isNext ? 'border-[var(--primary)]' : 'border-c',
        isDragging && 'opacity-70 bg-panel shadow-sheet-hover'
      )}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        {dragHandleProps && (
          <button
            type="button"
            aria-label={
              queueLabel ? `Reorder ${queueLabel} entry` : 'Reorder entry'
            }
            className="mt-0.5 rounded-full h-8 w-8 inline-flex items-center justify-center touch-none text-muted hover:text-fg hover:bg-[var(--hover)] cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] shrink-0"
            {...dragHandleProps}
          >
            <GripVertical className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
        <div className="space-y-1.5 min-w-0 text-sm">
          <div className="flex items-center gap-2">
            {queueLabel && (
              <span
                className={cn(
                  'inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium mono tabular-nums',
                  isNext
                    ? 'bg-primary text-primary-fg shadow-primary'
                    : 'border border-c bg-panel text-muted px-2'
                )}
              >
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
            <span className="mono text-xs uppercase tracking-wide">
              Lesson{' '}
            </span>
            {entry.lessonLearned}
          </p>
          <p className="text-muted">
            <span className="mono text-xs uppercase tracking-wide">
              Obstacles{' '}
            </span>
            {entry.obstacles}
          </p>
        </div>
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
