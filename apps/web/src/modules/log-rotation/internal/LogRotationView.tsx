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
    <div className="space-y-5 max-w-5xl">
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
        <>
          <section
            aria-labelledby="queued-heading"
            className="bg-card border border-c rounded"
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
        </>
      )}
    </div>
  );
}
