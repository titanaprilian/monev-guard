import {
  AlarmClock,
  ClipboardList,
  Link2,
  type LucideIcon,
} from 'lucide-react';

interface HowItWorksStep {
  icon: LucideIcon;
  title: string;
  body: string;
}

const STEPS: HowItWorksStep[] = [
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

export function HowItWorksSteps({
  headingLevel = 'h2',
}: {
  headingLevel?: 'h2' | 'h3';
}) {
  const Title = headingLevel;
  return (
    <ol className="space-y-3">
      {STEPS.map((step, index) => {
        const Icon = step.icon;
        return (
          <li key={step.title} className="sheet sheet-lift p-4 flex gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-panel text-primary">
              <Icon size={17} strokeWidth={2} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <Title className="text-sm font-medium text-fg">
                <span className="mono text-xs text-muted mr-2">
                  {index + 1}.
                </span>
                {step.title}
              </Title>
              <p className="mt-1 text-xs text-muted">{step.body}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
