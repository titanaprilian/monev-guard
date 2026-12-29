import { useCallback } from 'react';
import type { GuardConfig, UpdateGuardConfigInput } from '@repo/contracts';
import { api } from '@/lib/api';
import { useAsyncConfig } from './useAsyncConfig';

const loadGuard = () => api.guard.get();
const persistGuard = (input: UpdateGuardConfigInput) => api.guard.put(input);

export function useGuardConfig() {
  const load = useCallback(loadGuard, []);
  const persist = useCallback(persistGuard, []);

  return useAsyncConfig<GuardConfig, UpdateGuardConfigInput>({
    load,
    persist,
    loadError: 'Failed to load guard settings.',
    saveError: 'Failed to save guard settings.',
  });
}
