import { describe, expect, it } from 'vitest';
import {
  ClockInInvalidInputError,
  ClockInQueueEntryNotFoundError,
  ClockInUpstreamError,
} from '../../src/clock-in';

describe('clock-in errors', () => {
  it('preserves invalid-input messages and error identity', () => {
    const error = new ClockInInvalidInputError('log entry id is required');

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('ClockInInvalidInputError');
    expect(error.message).toBe('log entry id is required');
  });

  it('defaults the queue-entry not-found message', () => {
    const error = new ClockInQueueEntryNotFoundError();

    expect(error.name).toBe('ClockInQueueEntryNotFoundError');
    expect(error.message).toBe('queued log rotation entry not found');
  });

  it('provides the upstream default message and preserves causes', () => {
    const cause = new Error('upstream timeout');
    const unavailable = new ClockInUpstreamError();
    const caused = new ClockInUpstreamError('Monev rejected the request', {
      cause,
    });

    expect(unavailable.message).toBe('Monev clock-in service is unavailable');
    expect(caused.name).toBe('ClockInUpstreamError');
    expect(caused.message).toBe('Monev rejected the request');
    expect(caused.cause).toBe(cause);
  });
});
