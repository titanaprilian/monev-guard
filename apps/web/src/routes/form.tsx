import { createFileRoute } from '@tanstack/react-router';
import { ExampleForm } from '@/modules/example-form';

export const Route = createFileRoute('/form')({
  component: FormPage,
});

function FormPage() {
  return <ExampleForm />;
}
