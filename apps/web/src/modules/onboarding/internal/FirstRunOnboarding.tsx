import { useCallback, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/modules/auth';
import { useSiapkerjaConnection } from '@/modules/siapkerja';
import { OnboardingCanvas } from './OnboardingCanvas';
import { FirstRunPhaseContext } from './first-run-phase';
import { hasSkippedOnboarding, markOnboardingSkipped } from './skip-storage';

function FirstRunPhaseProvider({
  active,
  children,
}: {
  active: boolean;
  children: ReactNode;
}) {
  return (
    <FirstRunPhaseContext.Provider value={active}>
      {children}
    </FirstRunPhaseContext.Provider>
  );
}

export interface FirstRunOnboardingProps {
  children: ReactNode;
}

export function FirstRunOnboarding({ children }: FirstRunOnboardingProps) {
  const { isAuthenticated, isRegularUser } = useAuth();
  const [skipped, setSkipped] = useState(hasSkippedOnboarding);
  const [connectedViaCanvas, setConnectedViaCanvas] = useState(false);
  const toastedRef = useRef(false);

  const shouldGate = isAuthenticated && isRegularUser;
  const shouldCheckConnection = shouldGate && !skipped && !connectedViaCanvas;
  const { state } = useSiapkerjaConnection(shouldCheckConnection);

  const handleSkip = useCallback(() => {
    markOnboardingSkipped();
    setSkipped(true);
  }, []);

  const handleConnected = useCallback(() => {
    setConnectedViaCanvas(true);
    if (!toastedRef.current) {
      toastedRef.current = true;
      toast.success(
        'SiapKerja connected. Next, stock your logbook queue so Auto-Absen is ready for tonight.'
      );
    }
  }, []);

  const isReadyConnected =
    state.status === 'ready' && state.connection.connected;

  if (!shouldGate || skipped || connectedViaCanvas || isReadyConnected) {
    return (
      <FirstRunPhaseProvider active={false}>{children}</FirstRunPhaseProvider>
    );
  }

  if (state.status === 'loading') {
    return (
      <div className="max-w-6xl mx-auto" role="status">
        <div className="sheet sheet-lift p-4 space-y-3">
          <span className="block h-5 w-48 rounded-control bg-panel animate-pulse" />
          <span className="block h-9 w-full rounded-control bg-panel animate-pulse" />
          <p className="text-xs text-muted">
            Checking your SiapKerja connection…
          </p>
        </div>
      </div>
    );
  }

  return (
    <OnboardingCanvas
      isAuthenticated={isAuthenticated}
      onSkip={handleSkip}
      onConnected={handleConnected}
    />
  );
}
