import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { registerShutdownSignals } from '../../../src/lib/process-signals';

describe('process shutdown signals', () => {
  it.each(['SIGINT', 'SIGTERM'] as const)(
    'requests shutdown once on %s',
    (signal) => {
      const signals = new EventEmitter();
      const shutdown = vi.fn().mockResolvedValue(undefined);

      registerShutdownSignals(shutdown, signals);
      signals.emit(signal);
      signals.emit(signal);

      expect(shutdown).toHaveBeenCalledExactlyOnceWith(signal);
    }
  );
});
