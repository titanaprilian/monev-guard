import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { AlertTriangle } from 'lucide-react';
import type { LogRotationEntry } from '@repo/contracts';
import { Button } from '@/components/ui/button';
import { EntryFormDialog } from './EntryFormDialog';
import { EntryRow } from './EntryRow';
import { ImportJsonDialog } from './ImportJsonDialog';
import { SortableEntryRow } from './SortableEntryRow';
import { useLogRotationEntries } from './useLogRotationEntries';

function queueLabel(index: number): string {
  return index === 0 ? '#1 Next' : `#${index + 1}`;
}

function usedTime(entry: LogRotationEntry): number {
  return entry.usedAt ? new Date(entry.usedAt).getTime() : 0;
}

function runwayStatusMeta(queuedCount: number): {
  label: string;
  badgeClass: string;
} {
  if (queuedCount === 0) {
    return {
      label: 'Empty',
      badgeClass: 'border-[var(--warning)] text-[var(--warning)] bg-panel',
    };
  }
  if (queuedCount <= 2) {
    return {
      label: 'Low',
      badgeClass: 'border-[var(--warning)] text-[var(--warning)] bg-panel',
    };
  }
  return {
    label: 'Ready',
    badgeClass: 'border-[var(--success)] text-[var(--success)] bg-panel',
  };
}

function QueueRunwayCard({
  queuedCount,
  usedCount,
  nextActivity,
}: {
  queuedCount: number;
  usedCount: number;
  nextActivity: string | null;
}) {
  const status = runwayStatusMeta(queuedCount);

  return (
    <section
      aria-labelledby="runway-heading"
      className="bg-card border border-c rounded"
    >
      <div className="px-4 py-3 border-b border-c flex items-center justify-between gap-2">
        <h2 id="runway-heading" className="font-medium text-sm text-fg">
          Queue Runway
        </h2>
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded border text-xs font-medium mono ${status.badgeClass}`}
        >
          {status.label}
        </span>
      </div>

      <dl className="divide-y divide-[var(--border)] text-sm">
        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <dt className="text-xs mono text-muted uppercase tracking-wide">
            Queued Runway
          </dt>
          <dd className="text-xs font-medium text-fg mono tabular-nums">
            {queuedCount} {queuedCount === 1 ? 'entry' : 'entries'}
          </dd>
        </div>

        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <dt className="text-xs mono text-muted uppercase tracking-wide">
            Submitted
          </dt>
          <dd className="text-xs font-medium text-fg mono tabular-nums">
            {usedCount} {usedCount === 1 ? 'entry' : 'entries'}
          </dd>
        </div>

        <div className="px-4 py-3 space-y-1">
          <dt className="text-xs mono text-muted uppercase tracking-wide">
            #1 Next Entry
          </dt>
          <dd className="text-xs text-fg line-clamp-2">
            {nextActivity ?? 'No queued entry ready for Auto-Absen.'}
          </dd>
        </div>
      </dl>
    </section>
  );
}

export function LogRotationView() {
  const { state, reload, reorderQueued } = useLogRotationEntries();
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const queued =
    state.status === 'ready'
      ? state.entries
          .filter((entry) => !entry.used)
          .sort((a, b) => a.position - b.position)
      : [];
  const used =
    state.status === 'ready'
      ? state.entries
          .filter((entry) => entry.used)
          .sort((a, b) => usedTime(b) - usedTime(a))
      : [];

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = queued.findIndex((item) => item.id === active.id);
    const newIndex = queued.findIndex((item) => item.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const nextOrder = arrayMove(queued, oldIndex, newIndex);
    void reorderQueued(nextOrder.map((item) => item.id));
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      <header className="pb-3 border-b-2 border-c flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-fg">Log Rotation</h1>
          <p className="text-xs text-muted">
            Your personal logbook queue, used in order.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ImportJsonDialog onImported={reload} />
          <EntryFormDialog onSaved={reload} />
        </div>
      </header>

      <p
        role="note"
        className="bg-panel border border-c rounded px-4 py-2.5 text-xs text-muted"
      >
        Auto-Absen takes the #1 Next queued entry for each automatic clock-in
        and moves it to Used afterward.
      </p>

      {state.status === 'loading' && (
        <div
          role="status"
          aria-busy="true"
          className="px-4 py-8 text-center text-xs mono text-muted"
        >
          Loading log rotation queue...
        </div>
      )}

      {state.status === 'error' && (
        <div
          role="alert"
          className="bg-card border border-c rounded px-4 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <p className="text-sm text-[var(--error)]">{state.message}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void reload()}
          >
            Retry
          </Button>
        </div>
      )}

      {state.status === 'ready' && (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-6 items-start">
          <section
            aria-labelledby="queued-heading"
            className="bg-card border border-c rounded min-w-0"
          >
            <div className="px-4 py-3 border-b border-c flex items-center justify-between">
              <h2 id="queued-heading" className="font-medium text-sm text-fg">
                Queued (Unused)
              </h2>
              <span className="text-xs mono text-muted tabular-nums">
                {queued.length}
              </span>
            </div>
            {queued.length === 0 ? (
              <div className="p-4 space-y-3">
                <div
                  role="status"
                  className="rounded border border-[var(--warning)] bg-panel px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-fg"
                >
                  <AlertTriangle
                    size={15}
                    strokeWidth={2}
                    className="text-[var(--warning)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-medium text-fg">
                      Queue runway is empty
                    </p>
                    <p className="text-muted">
                      Auto-Absen needs at least one queued entry to submit your
                      daily log. Add an entry or reset a used one to keep
                      automatic clock-in running.
                    </p>
                  </div>
                </div>
                <p className="py-2 text-sm text-muted">
                  No queued entries. Add one to get started.
                </p>
              </div>
            ) : (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={queued.map((entry) => entry.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <ul className="divide-y divide-[var(--border)]">
                    {queued.map((entry, index) => (
                      <SortableEntryRow
                        key={entry.id}
                        entry={entry}
                        queueLabel={queueLabel(index)}
                        onChanged={reload}
                      />
                    ))}
                  </ul>
                </SortableContext>
              </DndContext>
            )}
          </section>

          <div className="space-y-6 min-w-0">
            <QueueRunwayCard
              queuedCount={queued.length}
              usedCount={used.length}
              nextActivity={queued[0]?.activityLog ?? null}
            />

            <section
              aria-labelledby="used-heading"
              className="bg-card border border-c rounded"
            >
              <div className="px-4 py-3 border-b border-c flex items-center justify-between">
                <h2 id="used-heading" className="font-medium text-sm text-fg">
                  Used
                </h2>
                <span className="text-xs mono text-muted tabular-nums">
                  {used.length}
                </span>
              </div>
              {used.length === 0 ? (
                <p className="px-4 py-6 text-sm text-muted">
                  No used entries yet.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {used.map((entry) => (
                    <EntryRow key={entry.id} entry={entry} onChanged={reload} />
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
