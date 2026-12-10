import { api } from '@/lib/api';

export type HealthProbeState =
  | { status: 'loading' }
  | {
      status: 'ready';
      apiOk: boolean;
      dbConnected: boolean;
      latencyMs: number;
      checkedAt: Date;
    }
  | {
      status: 'error';
      message: string;
      latencyMs: number | null;
      checkedAt: Date;
    };

/**
 * Probes GET /health and returns a typed readiness state with measured latency.
 */
export async function probeHealth(): Promise<HealthProbeState> {
  const start = performance.now();
  try {
    const res = await api.health.get();
    const latencyMs = Math.max(0, Math.round(performance.now() - start));

    if (res.error || !res.data) {
      return {
        status: 'error',
        message: 'API health check failed',
        latencyMs,
        checkedAt: new Date(),
      };
    }

    return {
      status: 'ready',
      apiOk: res.data.status === 'ok',
      dbConnected: Boolean(res.data.db),
      latencyMs,
      checkedAt: new Date(),
    };
  } catch (err: unknown) {
    const latencyMs = Math.max(0, Math.round(performance.now() - start));
    const message =
      err instanceof Error && err.message ? err.message : 'Unable to reach API';
    return {
      status: 'error',
      message,
      latencyMs,
      checkedAt: new Date(),
    };
  }
}
