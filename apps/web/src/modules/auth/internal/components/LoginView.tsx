import { AuthSplitLayout } from './AuthSplitLayout';
import { LoginForm } from './LoginForm';

export function LoginView() {
  return (
    <AuthSplitLayout>
      <LoginForm />
    </AuthSplitLayout>
  );
}
