import { useState, type FormEventHandler, type ReactNode } from 'react';
import {
  useForm,
  type DefaultValues,
  type FieldValues,
  type Resolver,
} from 'react-hook-form';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { extractApiErrorMessage } from './api-error';

export function useUserFormDialog<TValues extends FieldValues>(options: {
  resolver: Resolver<TValues>;
  defaultValues: DefaultValues<TValues>;
  fallbackError: string;
}) {
  const [open, setOpen] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<TValues>({
    resolver: options.resolver,
    defaultValues: options.defaultValues,
  });

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setServerError(null);
      form.reset();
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
    serverError,
    setServerError,
    form,
    handleOpenChange,
    handleApiFailure,
    handleThrownError,
  };
}

export interface UserDialogShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  triggerLabel: string;
  triggerVariant?: 'default' | 'outline';
  title: string;
  description: ReactNode;
  serverError: string | null;
  isSubmitting: boolean;
  submitLabel: string;
  submittingLabel: string;
  onSubmit: FormEventHandler<HTMLFormElement>;
  children: ReactNode;
}

export function UserDialogShell({
  open,
  onOpenChange,
  triggerLabel,
  triggerVariant = 'default',
  title,
  description,
  serverError,
  isSubmitting,
  submitLabel,
  submittingLabel,
  onSubmit,
  children,
}: UserDialogShellProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" variant={triggerVariant} size="sm">
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {serverError && (
            <div
              role="alert"
              className="rounded border border-[var(--error)] bg-panel px-3 py-2 text-xs text-[var(--error)]"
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
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? submittingLabel : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
