import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import {
  AlertTriangle,
  ArrowLeft,
  FileQuestion,
  Loader2,
  RotateCcw,
} from 'lucide-react';

interface RouterStateCardProps {
  badgeIcon: ReactNode;
  badgeText: string;
  title: string;
  description: string;
  role?: 'alert' | 'status';
  actions?: ReactNode;
}

function RouterStateCard({
  badgeIcon,
  badgeText,
  title,
  description,
  role,
  actions,
}: RouterStateCardProps) {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-4">
      <div
        role={role}
        className="w-full max-w-md sheet sheet-lift p-6 space-y-4"
      >
        <div className="flex items-center gap-2 text-xs mono text-muted">
          {badgeIcon}
          <span>{badgeText}</span>
        </div>

        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-fg">{title}</h1>
          <p className="text-sm text-muted">{description}</p>
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}

export function RouterPending() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-4">
      <div
        role="status"
        aria-live="polite"
        className="w-full max-w-md sheet sheet-lift p-6 flex items-center gap-3"
      >
        <Loader2
          size={18}
          strokeWidth={2}
          className="animate-spin text-primary shrink-0"
          aria-hidden="true"
        />
        <div>
          <p className="text-sm font-medium text-fg">Checking session…</p>
          <p className="text-xs mono text-muted">Verifying your session</p>
        </div>
      </div>
    </div>
  );
}

export interface RouterErrorProps {
  error: unknown;
  reset?: () => void;
}

export function RouterError({ error, reset }: RouterErrorProps) {
  const message =
    error instanceof Error && error.message
      ? error.message
      : 'An unexpected error occurred.';

  return (
    <RouterStateCard
      role="alert"
      badgeIcon={
        <AlertTriangle
          size={15}
          strokeWidth={2}
          className="text-[var(--error)]"
          aria-hidden="true"
        />
      }
      badgeText="ROUTE ERROR"
      title="Something went wrong"
      description={message}
      actions={
        <>
          {reset && (
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1.5 rounded-control motion-safe:active:translate-y-px bg-primary text-primary-fg px-3 py-1.5 text-xs font-medium transition-opacity hover:opacity-90 cursor-pointer"
            >
              <RotateCcw size={13} strokeWidth={2} aria-hidden="true" />
              <span>Try again</span>
            </button>
          )}
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-control border border-c px-3 py-1.5 text-xs font-medium text-fg hover-bg transition-colors"
          >
            <ArrowLeft size={13} strokeWidth={2} aria-hidden="true" />
            <span>Back to Overview</span>
          </Link>
        </>
      }
    />
  );
}

export function RouterNotFound() {
  return (
    <RouterStateCard
      badgeIcon={<FileQuestion size={15} strokeWidth={2} aria-hidden="true" />}
      badgeText="404"
      title="Page not found"
      description="The requested page does not exist."
      actions={
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-control motion-safe:active:translate-y-px bg-primary text-primary-fg px-3 py-1.5 text-xs font-medium transition-opacity hover:opacity-90"
        >
          <ArrowLeft size={13} strokeWidth={2} aria-hidden="true" />
          <span>Back to Overview</span>
        </Link>
      }
    />
  );
}
