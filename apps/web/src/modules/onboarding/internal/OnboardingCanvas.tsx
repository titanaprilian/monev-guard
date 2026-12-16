import { SiapkerjaConnectCard } from '@/modules/siapkerja';
import { Button } from '@/components/ui/button';
import { HowItWorksSteps } from './HowItWorksSteps';

export interface OnboardingCanvasProps {
  isAuthenticated: boolean;
  onSkip: () => void;
  onConnected: () => void;
}

export function OnboardingCanvas({
  isAuthenticated,
  onSkip,
  onConnected,
}: OnboardingCanvasProps) {
  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      <header className="pb-3 border-b-2 border-c">
        <p className="text-xs mono text-muted uppercase tracking-wide">
          First run · MonevGuard
        </p>
        <h1 className="mt-1 text-lg font-semibold text-fg">
          Welcome to MonevGuard
        </h1>
        <p className="mt-1 text-xs text-muted">
          Three steps take you from a blank timecard to tonight’s stamped
          check-in.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <HowItWorksSteps />

        <div className="space-y-3">
          <SiapkerjaConnectCard
            isAuthenticated={isAuthenticated}
            onConnected={onConnected}
          />
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Button variant="outline" size="sm" onClick={onSkip}>
              Skip for now
            </Button>
            <p className="text-xs text-muted">
              Explore the app now. You can connect SiapKerja later from Account
              Settings, even if Kemnaker SSO is unavailable today.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
