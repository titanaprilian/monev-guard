import { createRootRoute, Outlet, redirect } from '@tanstack/react-router';
import { ensureAuth, useAuth } from '@/modules/auth';
import { Shell } from '@/modules/shell';
import { Toaster } from '@/components/ui/sonner';

export const Route = createRootRoute({
  beforeLoad: async ({ location }) => {
    const isPublicRoute =
      location.pathname === '/login' || location.pathname === '/register';

    const isAuthenticated = await ensureAuth();

    if (!isPublicRoute && !isAuthenticated) {
      throw redirect({
        to: '/login',
      });
    }

    if (isPublicRoute && isAuthenticated) {
      throw redirect({
        to: '/',
      });
    }
  },
  component: RootComponent,
});

function RootComponent() {
  const { isAuthenticated } = useAuth();

  return (
    <>
      {isAuthenticated ? (
        <Shell>
          <Outlet />
        </Shell>
      ) : (
        <Outlet />
      )}
      <Toaster />
    </>
  );
}
