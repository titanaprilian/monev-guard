import { createFileRoute, redirect } from '@tanstack/react-router';
import { ensureRole } from '@/modules/auth';
import { GuardView } from '@/modules/guard';

export const Route = createFileRoute('/guard')({
  beforeLoad: async () => {
    const isAllowed = await ensureRole('user');
    if (!isAllowed) {
      throw redirect({
        to: '/',
      });
    }
  },
  component: GuardPage,
});

export function GuardPage() {
  return <GuardView />;
}
