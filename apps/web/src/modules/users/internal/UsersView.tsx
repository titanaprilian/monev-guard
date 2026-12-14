import type { UserRole } from '@repo/contracts';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/modules/auth';
import { AddUserDialog } from './AddUserDialog';
import { ChangePasswordDialog } from './ChangePasswordDialog';
import { DeleteUserDialog } from './DeleteUserDialog';
import { EditUserDialog } from './EditUserDialog';
import { useUsersDirectory } from './useUsersDirectory';

const ROLE_BADGE_STYLES: Record<UserRole, string> = {
  admin: 'bg-primary text-primary-fg',
  user: 'bg-panel text-muted border border-c',
};

function formatCreatedDate(value: Date | string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return 'N/A';
  }
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function UsersView() {
  const { state, reload } = useUsersDirectory();
  const { user: currentUser, checkAuth } = useAuth();

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      <header className="pb-3 border-b-2 border-c flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-fg">User Management</h1>
          <p className="text-xs text-muted">
            Directory of registered accounts and assigned access roles.
          </p>
        </div>
        <AddUserDialog onUserCreated={reload} />
      </header>

      <section className="sheet sheet-lift">
        <div className="px-4 py-3 border-b border-c flex items-center justify-between">
          <h2 className="font-medium text-sm text-fg">User Directory</h2>
          {state.status === 'ready' && (
            <span className="text-xs mono text-muted tabular-nums">
              {state.users.length}{' '}
              {state.users.length === 1 ? 'account' : 'accounts'}
            </span>
          )}
        </div>

        {state.status === 'loading' && (
          <div
            role="status"
            aria-busy="true"
            className="px-4 py-8 text-center text-xs mono text-muted"
          >
            Loading user directory...
          </div>
        )}

        {state.status === 'error' && (
          <div
            role="alert"
            className="px-4 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <p className="text-sm text-[var(--error)]">{state.message}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void reload()}
            >
              Retry
            </Button>
          </div>
        )}

        {state.status === 'ready' && state.users.length === 0 && (
          <div className="px-4 py-8 text-center text-sm text-muted">
            No users found.
          </div>
        )}

        {state.status === 'ready' && state.users.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-c bg-panel text-left">
                  <th
                    scope="col"
                    className="px-4 py-2.5 text-xs mono font-medium text-muted uppercase tracking-wide"
                  >
                    Name
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2.5 text-xs mono font-medium text-muted uppercase tracking-wide"
                  >
                    Email
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2.5 text-xs mono font-medium text-muted uppercase tracking-wide"
                  >
                    Role
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2.5 text-right text-xs mono font-medium text-muted uppercase tracking-wide"
                  >
                    Created
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-2.5 text-right text-xs mono font-medium text-muted uppercase tracking-wide"
                  >
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {state.users.map((entry) => {
                  const isSelf = currentUser?.id === entry.id;
                  return (
                    <tr key={entry.id} className="hover-bg transition-colors">
                      <td className="px-4 py-2.5 font-medium text-fg">
                        {entry.name || 'N/A'}
                      </td>
                      <td className="px-4 py-2.5 text-xs mono text-fg">
                        {entry.email}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium mono tabular-nums ${ROLE_BADGE_STYLES[entry.role]}`}
                        >
                          {entry.role}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right text-xs mono tabular-nums text-muted">
                        {formatCreatedDate(entry.createdAt)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <EditUserDialog
                            user={entry}
                            isSelf={isSelf}
                            onUserUpdated={async () => {
                              await reload();
                              if (isSelf) {
                                await checkAuth();
                              }
                            }}
                          />
                          <ChangePasswordDialog user={entry} />
                          <DeleteUserDialog
                            user={entry}
                            isSelf={isSelf}
                            onUserDeleted={reload}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
