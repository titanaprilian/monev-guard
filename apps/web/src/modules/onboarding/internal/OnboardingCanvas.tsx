import {
  AlarmClock,
  ClipboardList,
  Link2,
  type LucideIcon,
} from 'lucide-react';
import { SiapkerjaConnectCard } from '@/modules/siapkerja';
import { Button } from '@/components/ui/button';

export interface OnboardingCanvasProps {
  isAuthenticated: boolean;
  onSkip: () => void;
  onConnected: () => void;
}

interface OnboardingStep {
  icon: LucideIcon;
  title: string;
  body: string;
}

const STEPS: OnboardingStep[] = [
  {
    icon: Link2,
    title: 'Connect SiapKerja',
    body: 'Link your Kemnaker account. Credentials are verified live against Kemnaker SSO and stored encrypted.',
  },
  {
    icon: ClipboardList,
    title: 'Stock Logbook Queue',
    body: 'Prepare queue entries ahead of time, ≥100 characters per field, so nothing is rushed at 23:00.',
  },
  {
    icon: AlarmClock,
    title: 'Arm Auto-Absen',
    body: 'Arm the guard for the 17:00–23:00 WIB window and let tonight’s check-in stamp itself.',
  },
];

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
        <ol className="space-y-3">
          {STEPS.map((step, index) => {
            const Icon = step.icon;
            return (
              <li key={step.title} className="sheet sheet-lift p-4 flex gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-panel text-primary">
                  <Icon size={17} strokeWidth={2} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-medium text-fg">
                    <span className="mono text-xs text-muted mr-2">
                      {index + 1}.
                    </span>
                    {step.title}
                  </h2>
                  <p className="mt-1 text-xs text-muted">{step.body}</p>
                </div>
              </li>
            );
          })}
        </ol>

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
              Explore the app now. You can connect SiapKerja later from
              Account Settings, even if Kemnaker SSO is unavailable today.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
