import type { ComponentProps } from 'react';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

type LogbookTextareaProps = Omit<ComponentProps<'textarea'>, 'id'> & {
  id: string;
  label: string;
  error?: string;
  counter?: { current: number; minimum: number };
  showCounterError?: boolean;
};

export function LogbookTextarea({
  id,
  label,
  error,
  counter,
  showCounterError = false,
  className,
  rows = 3,
  ...props
}: LogbookTextareaProps) {
  const descriptionId = error
    ? `${id}-error`
    : counter
      ? `${id}-counter`
      : undefined;
  const isCounterError =
    Boolean(counter) &&
    counter!.current < counter!.minimum &&
    (Boolean(error) || showCounterError);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        {counter && (
          <span
            id={`${id}-counter`}
            className={cn(
              'text-xs mono tabular-nums',
              isCounterError ? 'text-[var(--error)]' : 'text-muted'
            )}
          >
            {counter.current} / {counter.minimum} min
          </span>
        )}
      </div>
      <Textarea
        id={id}
        rows={rows}
        aria-invalid={Boolean(error)}
        aria-describedby={descriptionId}
        className={className}
        {...props}
      />
      {error && (
        <p id={`${id}-error`} className="text-xs text-[var(--error)]">
          {error}
        </p>
      )}
    </div>
  );
}
