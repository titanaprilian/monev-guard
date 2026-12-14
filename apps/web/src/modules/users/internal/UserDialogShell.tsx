import { useState, type FormEventHandler, type ReactNode } from 'react';
import {
  useForm,
  type DefaultValues,
  type FieldValues,
  type Resolver,
} from 'react-hook-form';
import { Button, type ButtonProps } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { extractApiErrorMessage } from '@/lib/api-error';

export function useUserDialog(options: {
  fallbackError: string;
  onClose?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setServerError(null);
      options.onClose?.();
    }
  };

  const handleApiFailure = (err: unknown): string => {
    const message = extractApiErrorMessage(err, options.fallbackError);
    setServerError(message);
    return message;
  };

  const handleThrownError = (err: unknown): string => {
    const message =
      err instanceof Error && err.message ? err.message : options.fallbackError;
    setServerError(message);
    return message;
  };

  return {
    open,
    setOpen,
    serverError,
    setServerError,
    handleOpenChange,
    handleApiFailure,
    handleThrownError,
  };
}

export function useUserFormDialog<TValues extends FieldValues>(options: {
  resolver: Resolver<TValues>;
  defaultValues: DefaultValues<TValues>;
  fallbackError: string;
}) {
  const form = useForm<TValues>({
    resolver: options.resolver,
    defaultValues: options.defaultValues,
  });

  const dialog = useUserDialog({
    fallbackError: options.fallbackError,
    onClose: () => form.reset(),
  });

  return {
    open: dialog.open,
    serverError: dialog.serverError,
    setServerError: dialog.setServerError,
    form,
    handleOpenChange: dialog.handleOpenChange,
    handleApiFailure: dialog.handleApiFailure,
    handleThrownError: dialog.handleThrownError,
  };
}

export interface UserDialogShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  triggerLabel: string;
  triggerVariant?: ButtonProps['variant'];
  triggerDisabled?: boolean;
  title: string;
  description: ReactNode;
  serverError: string | null;
  isSubmitting: boolean;
  submitLabel: string;
  submittingLabel: string;
  submitVariant?: ButtonProps['variant'];
  onSubmit?: FormEventHandler<HTMLFormElement>;
  onConfirm?: () => void;
  children?: ReactNode;
}

export function UserDialogShell({
  open,
  onOpenChange,
  triggerLabel,
  triggerVariant = 'default',
  triggerDisabled = false,
  title,
  description,
  serverError,
  isSubmitting,
  submitLabel,
  submittingLabel,
  submitVariant = 'default',
  onSubmit,
  onConfirm,
  children,
}: UserDialogShellProps) {
  const body = (
    <>
      {serverError && (
        <div
          role="alert"
          className="rounded-control border border-[var(--error)] bg-panel px-3 py-2 text-xs text-[var(--error)] shadow-sm"
        >
          {serverError}
        </div>
      )}

      {children}

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={() => onOpenChange(false)}
          disabled={isSubmitting}
        >
          Cancel
        </Button>
        <Button
          type={onSubmit ? 'submit' : 'button'}
          variant={submitVariant}
          onClick={onSubmit ? undefined : onConfirm}
          disabled={isSubmitting}
        >
          {isSubmitting ? submittingLabel : submitLabel}
        </Button>
      </DialogFooter>
    </>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (isSubmitting && !nextOpen) {
          return;
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant={triggerVariant}
          size="sm"
          disabled={triggerDisabled}
        >
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {onSubmit ? (
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            {body}
          </form>
        ) : (
          <div className="space-y-4">{body}</div>
        )}
      </DialogContent>
    </Dialog>
  );
}
