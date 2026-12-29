import { Elysia, t } from 'elysia';
import {
  DEFAULT_NOTIFICATION_INTERVAL_MINUTES,
  DEFAULT_NOTIFICATION_LEAD_MINUTES,
  InvalidNotificationInputError,
  TelegramDeliveryBlockedError,
  TelegramDeliveryFailedError,
  TelegramNotConfiguredError,
  TelegramNotConnectedError,
  type NotificationsService,
} from '@repo/contracts';
import type { DbClient } from '@repo/db';
import { errorResponse, type ResponseSetLike } from '../../lib/response';
import { createUserRoute } from '../../lib/role-route';

function handleNotificationsRouteError(set: ResponseSetLike, err: unknown) {
  if (
    err instanceof InvalidNotificationInputError ||
    err instanceof TelegramNotConnectedError
  ) {
    return errorResponse(set, 400, err);
  }
  if (err instanceof TelegramDeliveryBlockedError) {
    return errorResponse(set, 409, err);
  }
  if (err instanceof TelegramNotConfiguredError) {
    return errorResponse(set, 503, err);
  }
  if (err instanceof TelegramDeliveryFailedError) {
    return errorResponse(set, 502, err);
  }
  throw err;
}

export interface NotificationsRoutesOptions {
  db: DbClient;
  notificationsService: NotificationsService;
}

const notificationConfigBody = t.Object({
  remindBeforeGuard: t.Optional(t.Boolean()),
  notifyAutoAbsenOutcome: t.Optional(t.Boolean()),
  leadMinutes: t.Optional(t.Number()),
  intervalMinutes: t.Optional(t.Number()),
});

export const notificationsRoutes = (options: NotificationsRoutesOptions) => {
  const service = options.notificationsService;
  const asUser = createUserRoute(options.db, handleNotificationsRouteError);

  return new Elysia({ name: 'notifications-routes' })
    .get('/notifications', (ctx) =>
      asUser(ctx, (userId) => service.getConfig(userId))
    )
    .put(
      '/notifications',
      ({ body, ...ctx }) =>
        asUser(ctx, (userId) =>
          service.updateConfig(userId, {
            remindBeforeGuard: body.remindBeforeGuard ?? true,
            notifyAutoAbsenOutcome: body.notifyAutoAbsenOutcome ?? true,
            leadMinutes: body.leadMinutes ?? DEFAULT_NOTIFICATION_LEAD_MINUTES,
            intervalMinutes:
              body.intervalMinutes ?? DEFAULT_NOTIFICATION_INTERVAL_MINUTES,
          })
        ),
      { body: notificationConfigBody }
    )
    .post('/notifications/telegram/link', (ctx) =>
      asUser(ctx, (userId) => service.createTelegramLink(userId))
    )
    .delete('/notifications/telegram', (ctx) =>
      asUser(ctx, (userId) => service.disconnectTelegram(userId))
    )
    .post('/notifications/test', (ctx) =>
      asUser(ctx, (userId) => service.sendTestNotification(userId))
    );
};
