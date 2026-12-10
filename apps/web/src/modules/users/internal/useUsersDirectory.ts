import { useCallback, useEffect, useState } from 'react';
import type { User } from '@repo/contracts';
import { api } from '@/lib/api';

export type UsersDirectoryState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; users: User[] };

function isUsersEnvelope(payload: unknown): payload is { data: User[] } {
  return (
    payload !== null &&
    typeof payload === 'object' &&
    'data' in payload &&
    Array.isArray((payload as { data: unknown }).data)
  );
}

export function useUsersDirectory() {
  const [state, setState] = useState<UsersDirectoryState>({
    status: 'loading',
  });

  const loadUsers = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const res = await api.users.get();
      if (res.error || !isUsersEnvelope(res.data)) {
        setState({
          status: 'error',
          message: 'Failed to load user directory.',
        });
        return;
      }

      setState({ status: 'ready', users: res.data.data });
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Failed to load user directory.';
      setState({ status: 'error', message });
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  return { state, reload: loadUsers };
}
