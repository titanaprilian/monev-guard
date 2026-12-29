import { Elysia } from 'elysia';
import type {
  AuthenticationService,
  ClockInService,
  NotificationsService,
  SiapkerjaService,
} from '@repo/contracts';
import type { AttendanceService } from './modules/attendances';
import type { DbClient } from '@repo/db';
import { cors } from '@elysiajs/cors';
import { rateLimit } from '@elysiajs/rate-limit';
import { errorResponse } from './lib/response';
import { attendanceRoutes } from './modules/attendances/http';
import { clockInRoutes } from './modules/clock-in/http';
import { authRoutes } from './modules/authentication/http';
import { guardRoutes } from './modules/guard/http';
import { healthRoutes } from './modules/health/http';
import { logRotationRoutes } from './modules/log-rotation/http';
import { notificationsRoutes } from './modules/notifications/http';
import { siapkerjaRoutes } from './modules/siapkerja/http';
import { usersRoutes } from './modules/users/http';
import { InternalServerError } from './lib/errors';

export interface CreateAppDeps {
  db: DbClient;
  auth: AuthenticationService;
  siapkerja: SiapkerjaService;
  attendance: AttendanceService;
  clockIn: ClockInService;
  notifications: NotificationsService;
}

function getAllowedOrigin(): string | undefined {
  if (process.env.NODE_ENV === 'development') {
    return 'http://localhost:5173';
  }
  return process.env.CORS_ORIGIN;
}

export const createApp = (deps: CreateAppDeps) => {
  const { db, auth, siapkerja, attendance, clockIn, notifications } = deps;
  const allowedOrigin = getAllowedOrigin();

  return new Elysia({ name: 'app' })
    .use(
      cors({
        origin: (request) => {
          const origin = request.headers.get('origin');
          if (!origin || !allowedOrigin) {
            return false;
          }
          return origin === allowedOrigin;
        },
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
        allowedHeaders: ['Content-Type', 'Authorization'],
        credentials: true,
        maxAge: 86400,
      })
    )
    .onError(({ code, error, request, set }) => {
      if (code === 'NOT_FOUND') {
        return;
      }
      console.error(
        `[${request.method}] ${new URL(request.url).pathname}`,
        error
      );
      return errorResponse(set, 500, new InternalServerError());
    })
    .use(
      rateLimit({
        duration: 60000,
        max: (key) => {
          if (key.endsWith(':login')) {
            return 10;
          }
          return 100;
        },
        generator: (request, server) => {
          const ip =
            server?.requestIP(request)?.address ||
            request.headers.get('x-forwarded-for') ||
            request.headers.get('x-real-ip') ||
            '127.0.0.1';
          const url = new URL(request.url);
          const isLogin = url.pathname === '/auth/login';
          return `${ip}:${isLogin ? 'login' : 'global'}`;
        },
        errorResponse: new Response(
          JSON.stringify({
            error: {
              code: 'RATE_LIMIT',
              message: 'rate-limit reached',
            },
          }),
          {
            status: 429,
            headers: {
              'Content-Type': 'application/json',
            },
          }
        ),
        skip: (request) => {
          if (process.env.NODE_ENV === 'test') {
            return request.headers.get('x-test-rate-limit') !== 'true';
          }
          return false;
        },
      })
    )
    .use(healthRoutes({ db }))
    .use(authRoutes({ authService: auth }))
    .use(usersRoutes({ db }))
    .use(logRotationRoutes({ db }))
    .use(guardRoutes({ db }))
    .use(siapkerjaRoutes({ db, siapkerjaService: siapkerja }))
    .use(attendanceRoutes({ db, attendanceService: attendance }))
    .use(clockInRoutes({ db, clockInService: clockIn }))
    .use(notificationsRoutes({ db, notificationsService: notifications }));
};

export type App = ReturnType<typeof createApp>;
