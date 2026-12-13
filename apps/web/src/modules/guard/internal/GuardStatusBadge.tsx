import { cn } from '@/lib/utils';
import type { GuardStatusKind } from './guardStatus';

const STATUS_META: Record<
  GuardStatusKind,
  { label: string; badgeClass: string; dotClass: string }
> = {
  armed: {
    label: 'Armed',
    badgeClass: 'border-[var(--success)] text-[var(--success)] bg-panel',
    dotClass: 'bg-[var(--success)]',
  },
  incomplete: {
    label: 'Setup incomplete',
    badgeClass: 'border-[var(--warning)] text-[var(--warning)] bg-panel',
    dotClass: 'bg-[var(--warning)]',
  },
  paused: {
    label: 'Paused',
    badgeClass: 'border-c text-muted bg-panel',
    dotClass: 'bg-[var(--muted)]',
  },
};

export function GuardStatusBadge({ status }: { status: GuardStatusKind }) {
  const meta = STATUS_META[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-xs font-medium mono tabular-nums shrink-0',
        meta.badgeClass
      )}
    >
      <span
        className={cn('size-1.5 rounded-full shrink-0', meta.dotClass)}
        aria-hidden="true"
      />
      {meta.label}
    </span>
  );
}
