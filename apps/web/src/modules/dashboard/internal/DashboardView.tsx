import { useCallback, useEffect, useRef, useState } from 'react';
import { FileCheck2, RefreshCw } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/modules/auth';
import { SiapkerjaConnectionSummary } from '@/modules/siapkerja';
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
            Live service readiness, system configuration, and active session
            controls.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {isAuthenticated && isRegularUser && (
            <Button asChild size="sm">
              <Link to="/clock-in">
                <FileCheck2 aria-hidden="true" />
                Fill the report today
              </Link>
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Refresh Health"
            aria-busy={isLoading}
            onClick={() => void runProbe()}
            disabled={isLoading}
          >
            <RefreshCw
              size={14}
              strokeWidth={2}
              className={isLoading ? 'animate-spin' : undefined}
              aria-hidden="true"
            />
            <span>{isLoading ? 'Refreshing...' : 'Refresh Health'}</span>
          </Button>
        </div>
      </header>

      <ReadinessStrip probe={probe} isAuthenticated={isAuthenticated} />

      <SiapkerjaConnectionSummary isAuthenticated={isAuthenticated} />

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
