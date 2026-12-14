import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useAuth, LogoutButton } from '@/modules/auth';
import { SiapkerjaConnectCard } from '@/modules/siapkerja';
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

export function ProfileView() {
  const { user, isAuthenticated, logoutAll } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [isRevoking, setIsRevoking] = useState(false);
  const navigate = useNavigate();

  const handleRevokeAll = async () => {
    setIsRevoking(true);
    try {
      await logoutAll();
      setIsOpen(false);
      navigate({ to: '/login' });
    } finally {
      setIsRevoking(false);
    }
  };

  const formattedDate = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : 'N/A';

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      <header className="pb-3 border-b-2 border-c">
        <h1 className="text-lg font-semibold text-fg">Account & Sessions</h1>
        <p className="text-xs text-muted">
          Review your account details and manage active device sessions.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <section className="sheet sheet-lift">
          <div className="px-4 py-3 border-b border-c flex items-center justify-between">
            <h2 className="font-medium text-sm text-fg">Account Details</h2>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full border border-[var(--success)] bg-panel text-xs font-medium mono text-[var(--success)]">
              Active Session
            </span>
          </div>

          <dl className="divide-y divide-[var(--border)] text-sm">
            <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 items-center hover-bg transition-colors">
              <dt className="text-xs mono text-muted uppercase tracking-wide">
                Name
              </dt>
              <dd className="sm:col-span-2 font-medium text-fg">
                {user?.name || 'N/A'}
              </dd>
            </div>

            <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 items-center hover-bg transition-colors">
              <dt className="text-xs mono text-muted uppercase tracking-wide">
                Email
              </dt>
              <dd className="sm:col-span-2 font-medium text-fg">
                {user?.email || 'N/A'}
              </dd>
            </div>

            <div className="px-4 py-3 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 items-center hover-bg transition-colors">
              <dt className="text-xs mono text-muted uppercase tracking-wide">
                Account Created
              </dt>
              <dd className="sm:col-span-2 mono text-xs text-fg">
                {formattedDate}
              </dd>
            </div>
          </dl>

          <div className="px-4 py-3 border-t border-c bg-panel flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-xs text-muted">
              End your current session on this device or revoke all active
              sessions.
            </span>
            <div className="flex items-center gap-2">
              <LogoutButton />

              <Dialog open={isOpen} onOpenChange={setIsOpen}>
                <DialogTrigger asChild>
                  <Button variant="destructive" size="sm" disabled={isRevoking}>
                    Revoke all sessions
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Revoke all sessions</DialogTitle>
                    <DialogDescription>
                      This will invalidate every active session across all
                      devices. You will be redirected to sign in again.
                    </DialogDescription>
                  </DialogHeader>
                  <DialogFooter>
                    <Button
                      variant="outline"
                      onClick={() => setIsOpen(false)}
                      disabled={isRevoking}
                    >
                      Cancel
                    </Button>
                    <Button
                      variant="destructive"
                      onClick={handleRevokeAll}
                      disabled={isRevoking}
                      aria-busy={isRevoking}
                    >
                      {isRevoking ? 'Revoking...' : 'Revoke all sessions'}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </section>

        <SiapkerjaConnectCard isAuthenticated={isAuthenticated} />
      </div>
    </div>
  );
}
