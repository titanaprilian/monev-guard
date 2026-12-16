import { Link } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '@/modules/auth';
import { AttendanceHistory } from '@/modules/attendances';
import { GuardOverview } from '@/modules/guard';
import { Button } from '@/components/ui/button';
import { SummarySheets } from './SummarySheets';
import { useDashboardSummary } from './useDashboardSummary';

function jakartaTodayLabel(): string {
  return new Intl.DateTimeFormat('en', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(new Date());
}

function UserOverview() {
  const { summary, refresh } = useDashboardSummary();
  const siapkerjaConnected =
    summary.guard.status === 'ready'
      ? summary.guard.data.siapkerjaConnected
      : undefined;
  return (
    <div className="space-y-4">
      <SummarySheets summary={summary} onRetry={() => void refresh()} />
      <GuardOverview />
      <AttendanceHistory siapkerjaConnected={siapkerjaConnected} />
    </div>
  );
}

export function DashboardView() {
  const { isAuthenticated, isRegularUser } = useAuth();
  const showUserOverview = isAuthenticated && isRegularUser;

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      <header className="pb-3 border-b-2 border-c flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold text-fg">Attendance Timecard</h1>
          <p className="mt-0.5 text-xs mono tabular-nums text-muted">
            {jakartaTodayLabel()} · Asia/Jakarta (WIB)
          </p>
          <p className="mt-1 text-xs text-muted">
            Tonight’s Auto-Absen status, your logbook queue, and this month’s
            stamped record.
          </p>
        </div>
        <Button asChild className="shrink-0">
          <Link to="/guard">
            Auto-Absen guard
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </Button>
      </header>

      {showUserOverview && <UserOverview />}
    </div>
  );
}
