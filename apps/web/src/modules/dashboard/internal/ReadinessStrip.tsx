import { Activity, AlertTriangle, Database, ShieldCheck } from 'lucide-react';
import type { HealthProbeState } from './healthProbe';

export interface ReadinessStripProps {
  probe: HealthProbeState;
  isAuthenticated: boolean;
}

type BadgeTone = 'success' | 'warning' | 'error';

const BADGE_CLASSES: Record<BadgeTone, string> = {
  success:
    'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300',
  warning:
    'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  error: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
};

function StatusBadge({ label, tone }: { label: string; tone: BadgeTone }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium mono ${BADGE_CLASSES[tone]}`}
    >
      {label}
    </span>
  );
}

function getApiStatus(probe: HealthProbeState): {
  label: string;
  tone: BadgeTone;
  detail: string;
} {
  if (probe.status === 'error') {
    return {
      label: 'Unreachable',
      tone: 'error',
      detail:
        probe.latencyMs !== null ? `${probe.latencyMs} ms` : 'Probe failed',
    };
  }
  if (probe.status === 'ready') {
    return {
      label: probe.apiOk ? 'Operational' : 'Degraded',
      tone: probe.apiOk ? 'success' : 'warning',
      detail: `${probe.latencyMs} ms`,
    };
  }
  return { label: 'Checking', tone: 'warning', detail: '—' };
}

function getDbStatus(probe: HealthProbeState): {
  label: string;
  tone: BadgeTone;
  detail: string;
} {
  if (probe.status === 'error') {
    return {
      label: 'Unavailable',
      tone: 'error',
      detail: 'API probe failed',
    };
  }
  if (probe.status === 'ready') {
    return {
      label: probe.dbConnected ? 'Connected' : 'Disconnected',
      tone: probe.dbConnected ? 'success' : 'warning',
      detail: probe.dbConnected
        ? 'PostgreSQL SELECT 1 ok'
        : 'Connection check failed',
    };
  }
  return { label: 'Checking', tone: 'warning', detail: '—' };
}

export function ReadinessStrip({
  probe,
  isAuthenticated,
}: ReadinessStripProps) {
  const isLoading = probe.status === 'loading';
  const apiStatus = getApiStatus(probe);
  const dbStatus = getDbStatus(probe);

  return (
    <section aria-label="Live readiness" className="space-y-3">
      {probe.status === 'error' && (
        <div
          role="alert"
          className="flex items-center gap-2.5 px-4 py-2.5 rounded border border-c bg-panel text-sm text-fg"
        >
          <AlertTriangle
            size={16}
            strokeWidth={2}
            className="text-[var(--error)] shrink-0"
            aria-hidden="true"
          />
          <span className="mono text-xs">
            Health probe failed: {probe.message}. Use Refresh Health to retry.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* API Readiness */}
        <div className="bg-card border border-c rounded p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs mono uppercase tracking-wide text-muted">
              <Activity size={14} strokeWidth={2} aria-hidden="true" />
              <span>API Readiness</span>
            </div>
            {isLoading ? (
              <span
                data-testid="readiness-skeleton"
                className="h-5 w-20 rounded bg-panel animate-pulse"
              />
            ) : (
              <StatusBadge label={apiStatus.label} tone={apiStatus.tone} />
            )}
          </div>
          {isLoading ? (
            <div className="h-6 w-24 rounded bg-panel animate-pulse" />
          ) : (
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-medium text-fg mono">
                GET /health
              </span>
              <span className="text-xs mono tabular-nums text-muted">
                {apiStatus.detail}
              </span>
            </div>
          )}
        </div>

        {/* Database */}
        <div className="bg-card border border-c rounded p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs mono uppercase tracking-wide text-muted">
              <Database size={14} strokeWidth={2} aria-hidden="true" />
              <span>Database</span>
            </div>
            {isLoading ? (
              <span
                data-testid="readiness-skeleton"
                className="h-5 w-20 rounded bg-panel animate-pulse"
              />
            ) : (
              <StatusBadge label={dbStatus.label} tone={dbStatus.tone} />
            )}
          </div>
          {isLoading ? (
            <div className="h-6 w-32 rounded bg-panel animate-pulse" />
          ) : (
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-medium text-fg">PostgreSQL</span>
              <span className="text-xs mono text-muted">{dbStatus.detail}</span>
            </div>
          )}
        </div>

        {/* Auth Transport */}
        <div className="bg-card border border-c rounded p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs mono uppercase tracking-wide text-muted">
              <ShieldCheck size={14} strokeWidth={2} aria-hidden="true" />
              <span>Auth Transport</span>
            </div>
            <StatusBadge
              label={isAuthenticated ? 'Active' : 'Inactive'}
              tone={isAuthenticated ? 'success' : 'error'}
            />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-medium text-fg mono">
              JWT + httpOnly Cookie
            </span>
            <span className="text-xs mono text-muted">Bearer</span>
          </div>
        </div>
      </div>
    </section>
  );
}
