import { Link } from '@tanstack/react-router';
import { useSiapkerjaConnection } from './useSiapkerjaConnection';

interface SiapkerjaConnectionSummaryProps {
  isAuthenticated: boolean;
}

export function SiapkerjaConnectionSummary({
  isAuthenticated,
}: SiapkerjaConnectionSummaryProps) {
  const { state } = useSiapkerjaConnection(isAuthenticated);

  if (!isAuthenticated) {
    return null;
  }

  return (
    <section
      aria-label="SiapKerja account status"
      className="bg-card border border-c rounded p-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="space-y-1">
        <h2 className="font-medium text-sm text-fg">SiapKerja account</h2>
        {state.status === 'loading' && (
          <p role="status" aria-live="polite" className="text-sm text-muted">
            Loading connection status...
          </p>
        )}
        {state.status === 'error' && (
          <p role="alert" className="text-sm text-[var(--error)]">
            {state.message}
          </p>
        )}
        {state.status === 'ready' && (
          <p className="text-sm text-muted">
            {state.connection.connected ? 'Connected' : 'Not connected'}
          </p>
        )}
      </div>
      <Link
        to="/profile"
        className="text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        {state.status === 'ready' && !state.connection.connected
          ? 'Connect account'
          : 'Manage account'}
      </Link>
    </section>
  );
}
