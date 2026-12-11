import { createFileRoute, redirect } from '@tanstack/react-router';
import { ensureRole } from '@/modules/auth';
import { ClockInView } from '@/modules/clock-in';

export const Route = createFileRoute('/clock-in')({
  beforeLoad: async () => {
    const isAllowed = await ensureRole('user');
    if (!isAllowed) {
      throw redirect({ to: '/' });
    }
  },
  component: ClockInPage,
});

function ClockInPage() {
  return <ClockInView />;
}
