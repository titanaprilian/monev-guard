import type { DbClient } from '@repo/db';

export async function withAdvisoryLock(
  db: DbClient,
  namespace: number,
  lockId: number,
  fn: () => Promise<void>
): Promise<boolean> {
  const session = await db.$client.reserve();
  let lockAcquired = false;

  try {
    const lockRows = await session`
      SELECT pg_try_advisory_lock(${namespace}, ${lockId}) AS acquired
    `;
    lockAcquired = lockRows[0]?.acquired === true;
    if (!lockAcquired) {
      return false;
    }
    await fn();
    return true;
  } finally {
    try {
      if (lockAcquired) {
        await session`
          SELECT pg_advisory_unlock(${namespace}, ${lockId})
        `;
      }
    } finally {
      await session.release();
    }
  }
}
