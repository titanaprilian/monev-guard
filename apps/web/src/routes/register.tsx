import { createFileRoute } from '@tanstack/react-router';
import { RegisterView } from '@/modules/auth';

export const Route = createFileRoute('/register')({
  component: RegisterPage,
});

export function RegisterPage() {
  return <RegisterView />;
}
