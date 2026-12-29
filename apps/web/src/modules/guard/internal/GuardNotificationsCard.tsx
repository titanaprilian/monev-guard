import { useEffect, useState, type FormEvent } from 'react';
import { Bell, ExternalLink, RefreshCw, Send, Unlink } from 'lucide-react';
import { toast } from 'sonner';
import {
  NOTIFICATION_INTERVAL_MINUTE_PRESETS,
  NOTIFICATION_LEAD_MINUTE_PRESETS,
  type NotificationConfig,
  type TelegramLinkResponse,
  type UpdateNotificationConfigInput,
} from '@repo/contracts';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { useNotificationConfig } from './useNotificationConfig';

type NotificationDraft = UpdateNotificationConfigInput;

function toDraft(config: NotificationConfig): NotificationDraft {
  return {
    remindBeforeGuard: config.remindBeforeGuard,
    notifyAutoAbsenOutcome: config.notifyAutoAbsenOutcome,
    leadMinutes: config.leadMinutes,
    intervalMinutes: config.intervalMinutes,
  };
}

function isDirty(
  draft: NotificationDraft,
  config: NotificationConfig
): boolean {
  return (
    draft.remindBeforeGuard !== config.remindBeforeGuard ||
    draft.notifyAutoAbsenOutcome !== config.notifyAutoAbsenOutcome ||
    draft.leadMinutes !== config.leadMinutes ||
    draft.intervalMinutes !== config.intervalMinutes
  );
}

function formatExpiry(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatLeadPreset(minutes: number): string {
  return minutes % 60 === 0 ? `${minutes / 60}h` : `${minutes}m`;
}

function StatusBadge({ config }: { config: NotificationConfig }) {
  if (!config.telegramConfigured) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--warning)] bg-panel px-2.5 py-0.5 text-xs mono text-[var(--warning)]">
        <span className="h-1.5 w-1.5 rounded-full bg-[var(--warning)]" />
        Not configured
      </span>
    );
  }
  if (config.telegramConnected) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--success)] bg-panel px-2.5 py-0.5 text-xs mono text-[var(--success)]">
        <span className="h-1.5 w-1.5 rounded-full bg-[var(--success)]" />
        Connected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-c bg-panel px-2.5 py-0.5 text-xs mono text-muted">
      <span className="h-1.5 w-1.5 rounded-full bg-[var(--muted)]" />
      Not connected
    </span>
  );
}

function TelegramConnectionPanel({
  config,
  pendingLink,
  isBusy,
  isLinking,
  isDisconnecting,
  isSendingTest,
  onConnect,
  onRefresh,
  onSendTest,
  onDisconnect,
}: {
  config: NotificationConfig;
  pendingLink: TelegramLinkResponse | null;
  isBusy: boolean;
  isLinking: boolean;
  isDisconnecting: boolean;
  isSendingTest: boolean;
  onConnect: () => void;
  onRefresh: () => void;
  onSendTest: () => void;
  onDisconnect: () => void;
}) {
  if (!config.telegramConfigured) {
    return (
      <div
        role="status"
        className="rounded-sheet border border-[var(--warning)] bg-panel p-3.5 text-xs text-fg space-y-1"
      >
        <p className="font-medium text-[var(--warning)]">
          Telegram bot is not configured on the server.
        </p>
        <p className="text-muted">
          Set <span className="mono">TELEGRAM_BOT_TOKEN</span> on the backend to
          enable account linking and Telegram notifications.
        </p>
      </div>
    );
  }

  if (config.telegramConnected) {
    return (
      <div className="rounded-sheet border border-c bg-panel p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-fg">Telegram linked</p>
            <p className="text-xs mono tabular-nums text-muted">
              Chat ID: {config.telegramChatId}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={onSendTest}
            >
              <Send size={13} aria-hidden="true" />
              {isSendingTest ? 'Sending...' : 'Send Test Notification'}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={onDisconnect}
            >
              <Unlink size={13} aria-hidden="true" />
              {isDisconnecting ? 'Disconnecting...' : 'Disconnect'}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-sheet border border-c bg-panel p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <p className="text-sm font-medium text-fg">Connect Telegram</p>
          <p className="text-xs text-muted">
            Link your Telegram chat to receive pre-guard reminders and
            Auto-Absen outcomes.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isBusy}
          onClick={onConnect}
        >
          {isLinking ? 'Generating link...' : 'Connect Telegram'}
        </Button>
      </div>

      {pendingLink && (
        <div className="rounded-control border border-c bg-card px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5 min-w-0">
            <a
              href={pendingLink.deepLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--primary)] hover:underline underline-offset-4"
            >
              Open in Telegram
              <ExternalLink size={12} aria-hidden="true" />
            </a>
            <p className="text-xs mono tabular-nums text-muted">
              One-time link expires at {formatExpiry(pendingLink.expiresAt)}.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={onRefresh}
          >
            <RefreshCw size={13} aria-hidden="true" />
            Check status
          </Button>
        </div>
      )}
    </div>
  );
}

function PresetGroup({
  legend,
  values,
  selected,
  disabled,
  formatLabel,
  onSelect,
}: {
  legend: string;
  values: readonly number[];
  selected: number;
  disabled: boolean;
  formatLabel: (value: number) => string;
  onSelect: (value: number) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-xs mono text-muted uppercase tracking-wide">
        {legend}
      </legend>
      <div className="flex flex-wrap gap-2">
        {values.map((value) => {
          const active = selected === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              disabled={disabled}
              onClick={() => onSelect(value)}
              className={cn(
                'rounded-full border px-3 py-1 text-xs mono tabular-nums transition-colors disabled:opacity-50',
                active
                  ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-fg)] shadow-primary'
                  : 'border-c bg-panel text-fg hover-bg'
              )}
            >
              {formatLabel(value)}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function GuardNotificationsCard() {
  const {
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
  } = useNotificationConfig();

  const [form, setForm] = useState<{
    draft: NotificationDraft | null;
    notice: string | null;
  }>({ draft: null, notice: null });

  const config = state.status === 'ready' ? state.config : null;
  const draft = form.draft;
  const notice = form.notice;

  useEffect(() => {
    if (config) {
      setForm((current) => ({ ...current, draft: toDraft(config) }));
    }
  }, [config]);

  const setNotice = (nextNotice: string | null) => {
    setForm((current) => ({ ...current, notice: nextNotice }));
  };

  const patchDraft = (patch: Partial<NotificationDraft>) => {
    setForm((current) =>
      current.draft
        ? { draft: { ...current.draft, ...patch }, notice: null }
        : current
    );
  };

  const isBusy = isSaving || isLinking || isDisconnecting || isSendingTest;

  const notifySuccess = (message: string) => {
    setNotice(message);
    toast.success(message);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft) return;
    setNotice(null);
    if (await save(draft)) {
      notifySuccess('Notification settings saved.');
    }
  };

  const handleConnect = async () => {
    setNotice(null);
    if (await createTelegramLink()) {
      setNotice('Telegram connect link created.');
    }
  };

  const handleSendTest = async () => {
    setNotice(null);
    if (await sendTestNotification()) {
      notifySuccess('Test notification sent to Telegram.');
    }
  };

  const handleDisconnect = async () => {
    setNotice(null);
    if (await disconnectTelegram()) {
      notifySuccess('Telegram disconnected.');
    }
  };

  return (
    <section className="sheet sheet-lift" aria-label="Notifications">
      <div className="px-4 py-3 border-b border-c flex items-center justify-between gap-3">
        <h2 className="font-medium text-sm text-fg flex items-center gap-2">
          <Bell size={15} strokeWidth={2} aria-hidden="true" />
          Notifications
        </h2>
        {config && <StatusBadge config={config} />}
      </div>

      <div className="p-4 space-y-5">
        {state.status !== 'ready' && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            {state.status === 'loading' ? (
              <p
                role="status"
                aria-busy="true"
                className="text-xs mono text-muted"
              >
                Loading notification settings...
              </p>
            ) : (
              <>
                <p role="alert" className="text-sm text-[var(--error)]">
                  {state.message}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void reload()}
                >
                  Retry
                </Button>
              </>
            )}
          </div>
        )}

        {config && (
          <>
            <TelegramConnectionPanel
              config={config}
              pendingLink={pendingLink}
              isBusy={isBusy}
              isLinking={isLinking}
              isDisconnecting={isDisconnecting}
              isSendingTest={isSendingTest}
              onConnect={() => void handleConnect()}
              onRefresh={() => void reload()}
              onSendTest={() => void handleSendTest()}
              onDisconnect={() => void handleDisconnect()}
            />

            {draft && (
              <form
                onSubmit={(event) => void handleSubmit(event)}
                className="space-y-4 pt-1 border-t border-c"
              >
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <Label htmlFor="notif-remind-before-guard">
                        Remind before Guard
                      </Label>
                      <p className="text-xs text-muted">
                        Send reminders before your scheduled Auto-Absen run.
                      </p>
                    </div>
                    <Switch
                      id="notif-remind-before-guard"
                      checked={draft.remindBeforeGuard}
                      disabled={isBusy}
                      onCheckedChange={(checked) =>
                        patchDraft({ remindBeforeGuard: checked })
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <Label htmlFor="notif-auto-absen-outcome">
                        Notify Auto-Absen outcome
                      </Label>
                      <p className="text-xs text-muted">
                        Send a summary after Auto-Absen succeeds or fails.
                      </p>
                    </div>
                    <Switch
                      id="notif-auto-absen-outcome"
                      checked={draft.notifyAutoAbsenOutcome}
                      disabled={isBusy}
                      onCheckedChange={(checked) =>
                        patchDraft({ notifyAutoAbsenOutcome: checked })
                      }
                    />
                  </div>
                </div>

                <PresetGroup
                  legend="Reminder lead time"
                  values={NOTIFICATION_LEAD_MINUTE_PRESETS}
                  selected={draft.leadMinutes}
                  disabled={isBusy}
                  formatLabel={formatLeadPreset}
                  onSelect={(leadMinutes) => patchDraft({ leadMinutes })}
                />

                <PresetGroup
                  legend="Reminder interval"
                  values={NOTIFICATION_INTERVAL_MINUTE_PRESETS}
                  selected={draft.intervalMinutes}
                  disabled={isBusy}
                  formatLabel={(value) => `${value}m`}
                  onSelect={(intervalMinutes) =>
                    patchDraft({ intervalMinutes })
                  }
                />

                {actionError && (
                  <p
                    role="alert"
                    className="rounded-control border border-[var(--error)] bg-panel px-3 py-2 shadow-sm text-xs text-[var(--error)]"
                  >
                    {actionError}
                  </p>
                )}

                {notice && (
                  <p
                    role="status"
                    className="rounded-control border border-[var(--success)] bg-panel px-3 py-2 shadow-sm text-xs text-[var(--success)]"
                  >
                    {notice}
                  </p>
                )}

                <div className="border-t border-c pt-3 flex flex-wrap items-center gap-2">
                  <Button type="submit" disabled={isBusy} aria-busy={isSaving}>
                    {isSaving ? 'Saving...' : 'Save notification settings'}
                  </Button>
                  {isDirty(draft, config) && (
                    <span className="text-xs rounded-full border border-[var(--warning)] bg-panel px-2 py-0.5 mono tabular-nums text-[var(--warning)]">
                      Unsaved changes
                    </span>
                  )}
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </section>
  );
}
