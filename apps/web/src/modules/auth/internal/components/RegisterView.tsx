import { AuthSplitLayout } from './AuthSplitLayout';
import { RegisterForm } from './RegisterForm';

export function RegisterView() {
  return (
    <AuthSplitLayout>
      <RegisterForm />
    </AuthSplitLayout>
  );
}
