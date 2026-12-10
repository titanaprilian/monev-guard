import './setup.bun';
import { beforeEach } from 'vitest';
import { truncateAll } from './utils/db';

/**
 * Every integration test starts with a clean database. Truncation runs before
 * each individual test so that tests within the same file cannot interfere with
 * one another.
 */
beforeEach(async () => {
  await truncateAll();
});
