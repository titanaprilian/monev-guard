import { describe, expect, it } from 'vitest';
import {
  InvalidLogRotationInputError,
  LogRotationEntryNotFoundError,
} from '../../src/log-rotation';

describe('log rotation errors', () => {
  it('carries the validation message', () => {
    const err = new InvalidLogRotationInputError('activityLog is required');
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('InvalidLogRotationInputError');
    expect(err.message).toBe('activityLog is required');
  });

  it('defaults the not-found message', () => {
    const err = new LogRotationEntryNotFoundError();
    expect(err.name).toBe('LogRotationEntryNotFoundError');
    expect(err.message).toBe('log rotation entry not found');
  });
});
