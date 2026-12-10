import { useState } from 'react';
import { useForm, type UseFormRegisterReturn } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { exampleFormSchema, type ExampleFormValues } from './schema';

interface FormFieldProps {
  id: 'name' | 'email';
  label: string;
  type: 'text' | 'email';
  placeholder: string;
  error?: string;
  registration: UseFormRegisterReturn;
}

function FormField({
  id,
  label,
  type,
  placeholder,
  error,
  registration,
}: FormFieldProps) {
  const errorId = `${id}-error`;

  return (
    <div>
      <Label
        htmlFor={id}
        className="block text-xs mono text-muted mb-1.5 uppercase tracking-wide"
      >
        {label}
      </Label>
      <Input
        id={id}
        type={type}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        className="mono"
        {...registration}
      />
      {error && (
        <p
          id={errorId}
          role="alert"
          className="mt-1 text-xs text-red-600 dark:text-red-400"
        >
          {error}
        </p>
      )}
    </div>
  );
}

export function ExampleForm() {
  const [submitted, setSubmitted] = useState<ExampleFormValues | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ExampleFormValues>({
    resolver: zodResolver(exampleFormSchema),
    defaultValues: { name: '', email: '' },
  });

  function onSubmit(values: ExampleFormValues) {
    setSubmitted(values);
  }

  function handleReset() {
    reset();
    setSubmitted(null);
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <header className="pb-3 border-b-2 border-c">
        <h1 className="text-lg font-semibold text-fg">Form Pattern</h1>
        <p className="text-xs text-muted">
          Validated input pattern using React Hook Form, Zod, and shared UI
          primitives.
        </p>
      </header>

      <section className="bg-card border border-c rounded">
        <div className="px-4 py-3 border-b border-c">
          <h2 className="font-medium text-sm text-fg">Example Submission</h2>
        </div>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="p-4 space-y-4"
          noValidate
        >
          <FormField
            id="name"
            label="Name"
            type="text"
            placeholder="Jane Doe"
            error={errors.name?.message}
            registration={register('name')}
          />

          <FormField
            id="email"
            label="Email"
            type="email"
            placeholder="jane@example.com"
            error={errors.email?.message}
            registration={register('email')}
          />

          <div className="pt-1 flex items-center gap-2">
            <Button type="submit" disabled={isSubmitting}>
              Submit
            </Button>
          </div>
        </form>
      </section>

      {submitted && (
        <section
          aria-label="Submission summary"
          className="bg-card border border-c rounded"
        >
          <div className="px-4 py-3 border-b border-c flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="font-medium text-sm text-fg">Valid submission</h2>
              <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium mono bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300">
                Validated
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleReset}
            >
              Reset form
            </Button>
          </div>

          <dl className="divide-y divide-[var(--border)] text-sm">
            <div className="px-4 py-2.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 items-center">
              <dt className="text-xs mono text-muted uppercase tracking-wide">
                Name
              </dt>
              <dd className="sm:col-span-2 font-medium text-fg">
                {submitted.name}
              </dd>
            </div>
            <div className="px-4 py-2.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 items-center">
              <dt className="text-xs mono text-muted uppercase tracking-wide">
                Email
              </dt>
              <dd className="sm:col-span-2 mono text-xs text-fg">
                {submitted.email}
              </dd>
            </div>
          </dl>
        </section>
      )}
    </div>
  );
}
