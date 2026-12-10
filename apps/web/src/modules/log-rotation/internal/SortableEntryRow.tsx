import type { ButtonHTMLAttributes } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { LogRotationEntry } from '@repo/contracts';
import { EntryRow } from './EntryRow';

export interface SortableEntryRowProps {
  entry: LogRotationEntry;
  queueLabel: string;
  onChanged: () => void | Promise<void>;
}

export function SortableEntryRow({
  entry,
  queueLabel,
  onChanged,
}: SortableEntryRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: entry.id });

  const dragHandleProps: ButtonHTMLAttributes<HTMLButtonElement> = {
    ...attributes,
    ...listeners,
  };

  return (
    <EntryRow
      entry={entry}
      queueLabel={queueLabel}
      onChanged={onChanged}
      rowRef={setNodeRef}
      rowStyle={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      isDragging={isDragging}
      dragHandleProps={dragHandleProps}
    />
  );
}
