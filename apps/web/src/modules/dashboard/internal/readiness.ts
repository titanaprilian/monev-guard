import type { DashboardSummary } from './useDashboardSummary';

export type SetupStepId = 'siapkerja' | 'queue' | 'guard';

export interface SetupStep {
  id: SetupStepId;
  complete: boolean;
}

export interface SetupReadiness {
  steps: SetupStep[];
  completedCount: number;
}

export function deriveSetupReadiness(
  summary: DashboardSummary
): SetupReadiness | null {
  if (summary.guard.status !== 'ready' || summary.queue.status !== 'ready') {
    return null;
  }

  const guard = summary.guard.data;
  const steps: SetupStep[] = [
    { id: 'siapkerja', complete: guard.siapkerjaConnected === true },
    {
      id: 'queue',
      complete: summary.queue.data.some((entry) => entry.used === false),
    },
    {
      id: 'guard',
      complete:
        guard.autoAbsen === true &&
        Boolean(guard.location) &&
        guard.latitude !== null &&
        guard.longitude !== null,
    },
  ];

  return {
    steps,
    completedCount: steps.filter((step) => step.complete).length,
  };
}
