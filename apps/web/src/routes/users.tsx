import { createFileRoute, redirect } from '@tanstack/react-router';
import { ensureRole } from '@/modules/auth';
import { UsersView } from '@/modules/users';

export const Route = createFileRoute('/users')({
  beforeLoad: async () => {
    const isAllowed = await ensureRole('admin');
    if (!isAllowed) {
      throw redirect({
        to: '/',
      });
    }
  },
  component: UsersPage,
});

export function UsersPage() {
  return <UsersView />;
}
