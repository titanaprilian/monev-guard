import { createFileRoute } from '@tanstack/react-router';
import { DashboardView } from '@/modules/dashboard';
import { FirstRunOnboarding } from '@/modules/onboarding';

export const Route = createFileRoute('/')({
  component: IndexPage,
});

function IndexPage() {
  return (
    <FirstRunOnboarding>
      <DashboardView />
    </FirstRunOnboarding>
  );
}
