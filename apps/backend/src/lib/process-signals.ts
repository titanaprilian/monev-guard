type ShutdownSignal = 'SIGINT' | 'SIGTERM';

type SignalRegistrar = {
  once(event: ShutdownSignal, listener: () => void): unknown;
};

export function registerShutdownSignals(
  shutdown: (signal: ShutdownSignal) => Promise<void>,
  signals: SignalRegistrar = process
): void {
  signals.once('SIGINT', () => {
    void shutdown('SIGINT');
  });
  signals.once('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}
