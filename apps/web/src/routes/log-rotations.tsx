import { createFileRoute, redirect } from '@tanstack/react-router';
import { ensureRole } from '@/modules/auth';
import { LogRotationView } from '@/modules/log-rotation';

export const Route = createFileRoute('/log-rotations')({
  beforeLoad: async () => {
    const isAllowed = await ensureRole('user');
    if (!isAllowed) {
      throw redirect({
        to: '/',
      });
    }
  },
  component: LogRotationsPage,
});

export function LogRotationsPage() {
  return <LogRotationView />;
}
