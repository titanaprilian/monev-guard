import { createContext, useContext } from 'react';

export const FirstRunPhaseContext = createContext(false);

export function useIsFirstRunOnboardingActive(): boolean {
  return useContext(FirstRunPhaseContext);
}
