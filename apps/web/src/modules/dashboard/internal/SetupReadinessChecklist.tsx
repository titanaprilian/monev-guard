import { Link } from '@tanstack/react-router';
import {
  AlarmClock,
  Check,
  ClipboardList,
  Link2,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { SetupReadiness, SetupStepId } from './readiness';

interface StepMeta {
  icon: LucideIcon;
  title: string;
  description: string;
  linkLabel: string;
  to: '/profile' | '/log-rotations' | '/guard';
}

const STEP_META: Record<SetupStepId, StepMeta> = {
  siapkerja: {
    icon: Link2,
    title: 'Connect SiapKerja',
    description:
      'Link your account so Auto-Absen can submit tonight’s check-in.',
    linkLabel: 'Connect in Account Settings',
    to: '/profile',
  },
  queue: {
    icon: ClipboardList,
    title: 'Stock your logbook queue',
    description: 'Add at least one unused entry for Auto-Absen to submit.',
    linkLabel: 'Open log rotation',
    to: '/log-rotations',
  },
  guard: {
    icon: AlarmClock,
    title: 'Configure location & arm Auto-Absen',
    description:
      'Set a check-in location and coordinates, then arm Auto-Absen.',
    linkLabel: 'Open Auto-Absen guard',
    to: '/guard',
  },
};

export interface SetupReadinessChecklistProps {
  readiness: SetupReadiness;
  onDismiss: () => void;
}

export function SetupReadinessChecklist({
  readiness,
  onDismiss,
}: SetupReadinessChecklistProps) {
  return (
    <section
      aria-labelledby="setup-readiness-heading"
      className="sheet p-4 space-y-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="setup-readiness-heading"
            className="text-sm font-medium text-fg"
          >
            Live setup readiness
          </h2>
          <p className="mt-1 text-xs text-muted">
            Finish these steps for tonight’s Auto-Absen run.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <span className="mono tabular-nums text-sm text-fg">
            {readiness.completedCount}/3
          </span>
          <Button type="button" variant="outline" size="sm" onClick={onDismiss}>
            Dismiss
          </Button>
        </div>
      </div>

      <ol className="space-y-3">
        {readiness.steps.map((step) => {
          const meta = STEP_META[step.id];
          const Icon = meta.icon;
          const badgeClass = step.complete
            ? 'border-[var(--success)] text-[var(--success)]'
            : 'border-[var(--warning)] text-[var(--warning)]';
          return (
            <li
              key={step.id}
              className="flex gap-3 rounded-control border border-c bg-panel p-3"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-card text-primary">
                <Icon size={17} strokeWidth={2} aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-medium text-fg">{meta.title}</h3>
                  <span
                    className={`inline-flex items-center gap-1 rounded border bg-panel px-2 py-0.5 text-xs font-medium mono tabular-nums ${badgeClass}`}
                  >
                    {step.complete && <Check size={12} aria-hidden="true" />}
                    {step.complete ? 'Complete' : 'Pending'}
                  </span>
                </div>
                <p className="text-xs text-muted">{meta.description}</p>
                {!step.complete && (
                  <Link
                    to={meta.to}
                    className="inline-block text-xs font-medium text-[var(--primary)] hover:underline underline-offset-4"
                  >
                    {meta.linkLabel}
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
