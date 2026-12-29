import { useCallback, useState } from 'react';
import type {
  NotificationConfig,
  SendTestNotificationResponse,
  TelegramLinkResponse,
  UpdateNotificationConfigInput,
} from '@repo/contracts';
import { api } from '@/lib/api';
import {
  errorMessage,
  extractApiErrorMessage,
  isDataEnvelope,
} from '@/lib/api-error';
import { useAsyncConfig } from './useAsyncConfig';

const LINK_ERROR = 'Failed to create Telegram connect link.';
const DISCONNECT_ERROR = 'Failed to disconnect Telegram.';
const TEST_ERROR = 'Failed to send test notification.';

const loadNotifications = () => api.notifications.get();
const persistNotifications = (input: UpdateNotificationConfigInput) =>
  api.notifications.put(input);

export function useNotificationConfig() {
  const [isLinking, setIsLinking] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [pendingLink, setPendingLink] = useState<TelegramLinkResponse | null>(
    null
  );

  const load = useCallback(loadNotifications, []);
  const persist = useCallback(persistNotifications, []);
  const onLoaded = useCallback((config: NotificationConfig) => {
    if (config.telegramConnected) {
      setPendingLink(null);
    }
  }, []);

  const {
    state,
    setConfig,
    reload,
    save,
    isSaving,
    saveError: actionError,
    setSaveError: setActionError,
  } = useAsyncConfig<NotificationConfig, UpdateNotificationConfigInput>({
    load,
    persist,
    loadError: 'Failed to load notification settings.',
    saveError: 'Failed to save notification settings.',
    onLoaded,
  });

  const createTelegramLink =
    useCallback(async (): Promise<TelegramLinkResponse | null> => {
      setIsLinking(true);
      setActionError(null);
      try {
        const res = await api.notifications.telegram.link.post();
        if (res.error || !isDataEnvelope<TelegramLinkResponse>(res.data)) {
          setActionError(extractApiErrorMessage(res.error, LINK_ERROR));
          return null;
        }
        setPendingLink(res.data.data);
        return res.data.data;
      } catch (err: unknown) {
        setActionError(errorMessage(err, LINK_ERROR));
        return null;
      } finally {
        setIsLinking(false);
      }
    }, [setActionError]);

  const disconnectTelegram =
    useCallback(async (): Promise<NotificationConfig | null> => {
      setIsDisconnecting(true);
      setActionError(null);
      try {
        const res = await api.notifications.telegram.delete();
        if (res.error || !isDataEnvelope<NotificationConfig>(res.data)) {
          setActionError(extractApiErrorMessage(res.error, DISCONNECT_ERROR));
          return null;
        }
        setPendingLink(null);
        setConfig(res.data.data);
        return res.data.data;
      } catch (err: unknown) {
        setActionError(errorMessage(err, DISCONNECT_ERROR));
        return null;
      } finally {
        setIsDisconnecting(false);
      }
    }, [setActionError, setConfig]);

  const sendTestNotification = useCallback(async (): Promise<boolean> => {
    setIsSendingTest(true);
    setActionError(null);
    try {
      const res = await api.notifications.test.post();
      if (
        res.error ||
        !isDataEnvelope<SendTestNotificationResponse>(res.data)
      ) {
        setActionError(extractApiErrorMessage(res.error, TEST_ERROR));
        await reload();
        return false;
      }
      return true;
    } catch (err: unknown) {
      setActionError(errorMessage(err, TEST_ERROR));
      return false;
    } finally {
      setIsSendingTest(false);
    }
  }, [reload, setActionError]);

  return {
    state,
    pendingLink,
    isSaving,
    isLinking,
    isDisconnecting,
    isSendingTest,
    actionError,
    reload,
    save,
    createTelegramLink,
    disconnectTelegram,
    sendTestNotification,
  };
}
