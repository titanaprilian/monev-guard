import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/modules/auth';
import { SiapkerjaConnectCard } from '@/modules/siapkerja';
import { probeHealth, type HealthProbeState } from './healthProbe';
import { ReadinessStrip } from './ReadinessStrip';
import { SystemSettingsLedger } from './SystemSettingsLedger';
import { CurrentSessionPanel } from './CurrentSessionPanel';
import { TodayAttendanceCard } from '@/modules/attendances';

export function DashboardView() {
  const { user, isAuthenticated, isRegularUser, logoutAll } = useAuth();
  const [probe, setProbe] = useState<HealthProbeState>({ status: 'loading' });
  const mountedRef = useRef(true);

  const runProbe = useCallback(async () => {
    setProbe({ status: 'loading' });
    const result = await probeHealth();
    if (mountedRef.current) {
      setProbe(result);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void runProbe();
    return () => {
      mountedRef.current = false;
    };
  }, [runProbe]);

  const isLoading = probe.status === 'loading';

  return (
    <div className="space-y-5">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b-2 border-c">
        <div>
          <h1 className="text-lg font-semibold text-fg">System Overview</h1>
          <p className="text-xs text-muted">
            Live service readiness, starter configuration, and active session
            controls.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Refresh Health"
          aria-busy={isLoading}
          onClick={() => void runProbe()}
          disabled={isLoading}
          className="self-start sm:self-auto"
        >
          <RefreshCw
            size={14}
            strokeWidth={2}
            className={isLoading ? 'animate-spin' : undefined}
            aria-hidden="true"
          />
          <span>{isLoading ? 'Refreshing...' : 'Refresh Health'}</span>
        </Button>
      </header>

      <ReadinessStrip probe={probe} isAuthenticated={isAuthenticated} />

      <SiapkerjaConnectCard isAuthenticated={isAuthenticated} />

      {isAuthenticated && isRegularUser && <TodayAttendanceCard />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SystemSettingsLedger />
        <CurrentSessionPanel
          email={user?.email}
          isAuthenticated={isAuthenticated}
          onRevokeAll={logoutAll}
        />
      </div>
    </div>
  );
}
