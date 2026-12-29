import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import type {
  AuthenticationService,
  ClockInService,
  NotificationsService,
  SiapkerjaService,
} from '@repo/contracts';
import type { AttendanceService } from '@/modules/attendances';
import type { DbClient } from '@repo/db';
import { createApp } from '@/app';

function createTestApp() {
  const mockDb = {
    $client: {
      unsafe: async () => [{ '?column?': 1 }],
    },
  } as unknown as DbClient;

  const mockAuth = {
    verifyCredentials: async () => {
      throw new Error('invalid');
    },
  } as unknown as AuthenticationService;

  return createApp({
    db: mockDb,
    auth: mockAuth,
    siapkerja: {} as SiapkerjaService,
    attendance: {} as AttendanceService,
    clockIn: {} as ClockInService,
    notifications: {} as NotificationsService,
  });
}

describe('rate-limit property-based tests', () => {
  it('skips rate limiting in test mode when x-test-rate-limit header is absent', async () => {
    const app = createTestApp();

    await fc.assert(
      fc.asyncProperty(fc.ipV4(), async (ip) => {
        for (let i = 0; i < 12; i++) {
          const res = await app.handle(
            new Request('http://localhost/health', {
              headers: { 'x-forwarded-for': ip },
            })
          );
          expect(res.status).toBe(200);
        }
      }),
      { numRuns: 3 }
    );
  });

  it('enforces the 10-request /auth/login bucket per distinct IP when enabled', async () => {
    const app = createTestApp();

    await fc.assert(
      fc.asyncProperty(
        fc.tuple(fc.ipV4(), fc.ipV4()).filter(([a, b]) => a !== b),
        async ([ipA, ipB]) => {
          for (let i = 0; i < 10; i++) {
            const res = await app.handle(
              new Request('http://localhost/auth/login', {
                method: 'POST',
                headers: {
                  'content-type': 'application/json',
                  'x-test-rate-limit': 'true',
                  'x-forwarded-for': ipA,
                },
                body: JSON.stringify({
                  email: 'a@b.com',
                  password: 'password123',
                }),
              })
            );
            expect(res.status).not.toBe(429);
          }

          const blocked = await app.handle(
            new Request('http://localhost/auth/login', {
              method: 'POST',
              headers: {
                'content-type': 'application/json',
                'x-test-rate-limit': 'true',
                'x-forwarded-for': ipA,
              },
              body: JSON.stringify({
                email: 'a@b.com',
                password: 'password123',
              }),
            })
          );
          expect(blocked.status).toBe(429);
          expect(await blocked.json()).toEqual({
            error: {
              code: 'RATE_LIMIT',
              message: 'rate-limit reached',
            },
          });

          // Distinct IP retains its own bucket
          const otherIpRes = await app.handle(
            new Request('http://localhost/auth/login', {
              method: 'POST',
              headers: {
                'content-type': 'application/json',
                'x-test-rate-limit': 'true',
                'x-real-ip': ipB,
              },
              body: JSON.stringify({
                email: 'a@b.com',
                password: 'password123',
              }),
            })
          );
          expect(otherIpRes.status).not.toBe(429);
        }
      ),
      { numRuns: 3 }
    );
  });

  it('uses the higher global bucket for non-login routes', async () => {
    const app = createTestApp();

    for (let i = 0; i < 15; i++) {
      const res = await app.handle(
        new Request('http://localhost/health', {
          headers: {
            'x-test-rate-limit': 'true',
            'x-forwarded-for': '198.51.100.77',
          },
        })
      );
      expect(res.status).toBe(200);
    }
  });
});
