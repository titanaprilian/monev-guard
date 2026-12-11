import { AlertTriangle } from 'lucide-react';

export function SiapkerjaAlert({ message }: { message: string }) {
  return (
    <div role="alert" className="flex items-center gap-2.5 text-sm text-fg">
      <AlertTriangle
        size={16}
        strokeWidth={2}
        className="text-[var(--error)] shrink-0"
        aria-hidden="true"
      />
      <span className="mono text-xs">{message}</span>
    </div>
  );
}
