import { createRouter } from '@tanstack/react-router';
import { RouterPending, RouterError, RouterNotFound } from '@/modules/shell';
import { routeTree } from './routeTree.gen';

export const router = createRouter({
  routeTree,
  defaultPendingComponent: RouterPending,
  defaultErrorComponent: RouterError,
  defaultNotFoundComponent: RouterNotFound,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
