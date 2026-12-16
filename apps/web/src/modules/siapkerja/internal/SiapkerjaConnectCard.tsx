import { useState, type FormEvent } from 'react';
import { BadgeCheck, Pencil, RefreshCw, Unplug } from 'lucide-react';
import type { ConnectSiapkerjaInput } from '@repo/contracts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { SiapkerjaAlert } from './SiapkerjaAlert';
import { SiapkerjaCredentialsDialog } from './SiapkerjaCredentialsDialog';
import { SiapkerjaDisconnectDialog } from './SiapkerjaDisconnectDialog';
import { useSiapkerjaConnection } from './useSiapkerjaConnection';

export interface SiapkerjaConnectCardProps {
  isAuthenticated: boolean;
  onConnected?: () => void;
}

function formatVerifiedAt(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return 'Unknown';
  }
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SiapkerjaConnectCard({
  isAuthenticated,
  onConnected,
}: SiapkerjaConnectCardProps) {
  const {
    state,
    pendingAction,
    connectError,
    actionError,
    updateError,
    connect,
    updateCredentials,
    verify,
    disconnect,
    reload,
  } = useSiapkerjaConnection(isAuthenticated);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [credentialsOpen, setCredentialsOpen] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);

  if (!isAuthenticated) {
    return null;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const connected = await connect({ username, password });
    if (connected) {
      setPassword('');
      onConnected?.();
    }
  };

  const handleUpdateCredentials = async (input: ConnectSiapkerjaInput) => {
    const updated = await updateCredentials(input);
    if (updated) {
      setCredentialsOpen(false);
    }
  };

  const handleDisconnect = async () => {
    const disconnected = await disconnect();
    if (disconnected) {
      setDisconnectOpen(false);
    }
  };

  if (state.status === 'loading') {
    return (
      <section
        aria-label="SiapKerja connection"
        className="sheet sheet-lift p-4 space-y-3"
      >
        <span
          data-testid="siapkerja-skeleton"
          className="block h-5 w-40 rounded-control bg-panel animate-pulse"
        />
        <span className="block h-9 w-full rounded-control bg-panel animate-pulse" />
      </section>
    );
  }

  if (state.status === 'error') {
    return (
      <section
        aria-label="SiapKerja connection"
        className="sheet sheet-lift p-4 space-y-3"
      >
        <h2 className="font-medium text-sm text-fg">SiapKerja Account</h2>
        <SiapkerjaAlert message={state.message} />
        <Button variant="outline" size="sm" onClick={() => void reload()}>
          <RefreshCw size={14} strokeWidth={2} aria-hidden="true" />
          <span>Retry</span>
        </Button>
      </section>
    );
  }

  const { connection } = state;

  if (!connection.connected) {
    const isConnecting = pendingAction === 'connect';

    return (
      <section aria-label="SiapKerja connection" className="sheet sheet-lift">
        <div className="px-4 py-3 border-b border-c flex items-center justify-between gap-3">
          <h2 className="font-medium text-sm text-fg">SiapKerja Account</h2>
          <span
            data-connection-state="disconnected"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[var(--error)] bg-panel text-xs font-medium mono text-[var(--error)]"
          >
            <Unplug size={12} strokeWidth={2} aria-hidden="true" />
            Not connected
          </span>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <p className="text-xs text-muted">
            Link your Kemnaker SiapKerja account to sync your participant
            profile. Credentials are verified live and stored encrypted.
          </p>

          {connectError && <SiapkerjaAlert message={connectError} />}

          <div className="space-y-1.5">
            <Label
              htmlFor="siapkerja-username"
              className="text-xs mono text-muted uppercase tracking-wide"
            >
              SiapKerja username or email
            </Label>
            <Input
              id="siapkerja-username"
              name="username"
              autoComplete="username"
              placeholder="ani@example.com"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              disabled={isConnecting}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="siapkerja-password"
              className="text-xs mono text-muted uppercase tracking-wide"
            >
              SiapKerja password
            </Label>
            <PasswordInput
              id="siapkerja-password"
              name="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={isConnecting}
              required
            />
          </div>

          <Button
            type="submit"
            size="sm"
            disabled={isConnecting}
            aria-busy={isConnecting}
          >
            {isConnecting ? 'Connecting...' : 'Connect SiapKerja'}
          </Button>
        </form>
      </section>
    );
  }

  const { profile } = connection;
  const isBusy = pendingAction !== null;

  return (
    <>
      <section aria-label="SiapKerja connection" className="sheet sheet-lift">
        <div className="px-4 py-3 border-b border-c flex items-center justify-between gap-3">
          <h2 className="font-medium text-sm text-fg">SiapKerja Account</h2>
          <span
            data-connection-state="connected"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[var(--success)] bg-panel text-xs font-medium mono text-[var(--success)]"
          >
            <BadgeCheck size={12} strokeWidth={2} aria-hidden="true" />
            Connected
          </span>
        </div>

        <dl className="divide-y divide-[var(--border)] text-sm">
          <div className="px-4 py-2.5 flex items-center justify-between gap-4 hover-bg transition-colors">
            <dt className="text-xs mono text-muted uppercase tracking-wide">
              SiapKerja username
            </dt>
            <dd className="text-xs mono font-medium text-fg truncate">
              {connection.siapkerjaUsername}
            </dd>
          </div>
          <div className="px-4 py-2.5 flex items-center justify-between gap-4 hover-bg transition-colors">
            <dt className="text-xs mono text-muted uppercase tracking-wide">
              Last verified
            </dt>
            <dd
              data-testid="siapkerja-last-verified"
              className="text-xs mono tabular-nums font-medium text-fg"
            >
              {formatVerifiedAt(connection.lastVerifiedAt)}
            </dd>
          </div>
          <div className="px-4 py-2.5 flex items-center justify-between gap-4 hover-bg transition-colors">
            <dt className="text-xs mono text-muted uppercase tracking-wide">
              Full name
            </dt>
            <dd className="text-xs font-medium text-fg truncate">
              {profile.fullname}
            </dd>
          </div>
          <div className="px-4 py-2.5 flex items-center justify-between gap-4 hover-bg transition-colors">
            <dt className="text-xs mono text-muted uppercase tracking-wide">
              Host company (Mitra)
            </dt>
            <dd className="text-xs font-medium text-fg truncate">
              {profile.mitra ?? 'N/A'}
            </dd>
          </div>
          <div className="px-4 py-2.5 flex items-center justify-between gap-4 hover-bg transition-colors">
            <dt className="text-xs mono text-muted uppercase tracking-wide">
              Position
            </dt>
            <dd className="text-xs font-medium text-fg truncate">
              {profile.position ?? 'N/A'}
            </dd>
          </div>
        </dl>

        <div className="px-4 py-3 border-t border-c bg-panel space-y-3">
          {actionError && !credentialsOpen && !disconnectOpen && (
            <SiapkerjaAlert message={actionError} />
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void verify()}
              disabled={isBusy}
              aria-busy={pendingAction === 'verify'}
            >
              <RefreshCw
                size={14}
                strokeWidth={2}
                className={
                  pendingAction === 'verify' ? 'animate-spin' : undefined
                }
                aria-hidden="true"
              />
              <span>
                {pendingAction === 'verify' ? 'Re-verifying...' : 'Re-verify'}
              </span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCredentialsOpen(true)}
              disabled={isBusy}
            >
              <Pencil size={14} strokeWidth={2} aria-hidden="true" />
              <span>Update Credentials</span>
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setDisconnectOpen(true)}
              disabled={isBusy}
            >
              <Unplug size={14} strokeWidth={2} aria-hidden="true" />
              <span>Disconnect</span>
            </Button>
          </div>
        </div>
      </section>

      <SiapkerjaCredentialsDialog
        open={credentialsOpen}
        onOpenChange={setCredentialsOpen}
        initialUsername={connection.siapkerjaUsername}
        isSubmitting={pendingAction === 'update'}
        error={updateError}
        onSubmit={(input) => void handleUpdateCredentials(input)}
      />

      <SiapkerjaDisconnectDialog
        open={disconnectOpen}
        onOpenChange={setDisconnectOpen}
        username={connection.siapkerjaUsername}
        isSubmitting={pendingAction === 'disconnect'}
        error={actionError}
        onConfirm={() => void handleDisconnect()}
      />
    </>
  );
}
