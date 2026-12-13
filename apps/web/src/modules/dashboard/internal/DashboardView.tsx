import { useAuth } from '@/modules/auth';
import { AttendanceHistory, TodayAttendanceCard } from '@/modules/attendances';
import { GuardOverview } from '@/modules/guard';

export function DashboardView() {
  const { isAuthenticated, isRegularUser } = useAuth();
  const showUserOverview = isAuthenticated && isRegularUser;

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      <header className="pb-3 border-b-2 border-c">
        <h1 className="text-lg font-semibold text-fg">Overview</h1>
        <p className="text-xs text-muted">
          Monitor your automatic attendance guard and Monev records.
        </p>
      </header>

      {showUserOverview && (
        <div className="space-y-4">
          <GuardOverview />
          <TodayAttendanceCard />
          <AttendanceHistory />
        </div>
      )}
    </div>
  );
}
