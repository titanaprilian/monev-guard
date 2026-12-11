import { createFileRoute, redirect } from '@tanstack/react-router';
import { ensureRole } from '@/modules/auth';
import { AttendanceView } from '@/modules/attendances';

export const Route = createFileRoute('/attendances')({
  beforeLoad: async () => {
    const isAllowed = await ensureRole('user');
    if (!isAllowed) {
      throw redirect({ to: '/' });
    }
  },
  component: AttendancesPage,
});

function AttendancesPage() {
  return <AttendanceView />;
}
