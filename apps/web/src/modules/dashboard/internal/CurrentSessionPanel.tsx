import { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowUpRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

export interface CurrentSessionPanelProps {
  email: string | null | undefined;
  isAuthenticated: boolean;
  onRevokeAll: () => Promise<void>;
}

export function CurrentSessionPanel({
  email,
  isAuthenticated,
  onRevokeAll,
}: CurrentSessionPanelProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [isRevoking, setIsRevoking] = useState(false);
  const navigate = useNavigate();

  const handleConfirmRevoke = async () => {
    setIsRevoking(true);
    try {
      await onRevokeAll();
      setDialogOpen(false);
      navigate({ to: '/login' });
    } finally {
      setIsRevoking(false);
    }
  };

  return (
    <section className="bg-card border border-c rounded flex flex-col justify-between">
      <div>
        <div className="px-4 py-3 border-b border-c flex items-center justify-between">
          <h2 className="font-medium text-sm text-fg">Current Session</h2>
          <Link
            to="/form"
            className="inline-flex items-center gap-1 text-xs mono text-primary hover:underline"
          >
            <span>Form Pattern</span>
            <ArrowUpRight size={13} strokeWidth={2} aria-hidden="true" />
          </Link>
        </div>

        <dl className="divide-y divide-[var(--border)] text-sm">
          <div className="px-4 py-2.5 flex items-center justify-between gap-4">
            <dt className="text-xs mono text-muted">account.email</dt>
            <dd className="text-xs mono font-medium text-fg truncate">
              {email ?? 'N/A'}
            </dd>
          </div>
          <div className="px-4 py-2.5 flex items-center justify-between gap-4">
            <dt className="text-xs mono text-muted">token.auto_refresh</dt>
            <dd className="text-xs mono font-medium text-fg">
              {isAuthenticated ? 'Enabled (silent refresh)' : 'Disabled'}
            </dd>
          </div>
        </dl>
      </div>

      <div className="px-4 py-3 border-t border-c bg-panel flex items-center justify-between gap-3">
        <span className="text-xs text-muted">
          Invalidate all active refresh tokens across devices.
        </span>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button variant="destructive" size="sm">
              Revoke all sessions
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Revoke all sessions</DialogTitle>
              <DialogDescription>
                This will invalidate every active session and refresh token
                across all devices. You will be redirected to sign in again.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={isRevoking}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={handleConfirmRevoke}
                disabled={isRevoking}
              >
                {isRevoking ? 'Revoking...' : 'Confirm revoke'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </section>
  );
}
