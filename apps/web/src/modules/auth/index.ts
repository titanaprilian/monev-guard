import {
  hasRole,
  isAdmin,
  isRegularUser,
  type UserRole,
} from '@repo/contracts';
import { useAuthStore } from './internal/store';
import { LoginView } from './internal/components/LoginView';
import { LogoutButton } from './internal/components/LogoutButton';

export const useAuth = () => {
  const user = useAuthStore((state) => state.user);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isLoading = useAuthStore((state) => state.isLoading);
  const error = useAuthStore((state) => state.error);
  const checkAuth = useAuthStore((state) => state.checkAuth);
  const login = useAuthStore((state) => state.login);
  const logout = useAuthStore((state) => state.logout);
  const logoutAll = useAuthStore((state) => state.logoutAll);

  return {
    user,
    isAuthenticated,
    isLoading,
    error,
    isAdmin: isAdmin(user),
    isRegularUser: isRegularUser(user),
    hasRole: (role: UserRole) => hasRole(user, role),
    checkAuth,
    login,
    logout,
    logoutAll,
  };
};

export const ensureAuth = async (): Promise<boolean> => {
  const state = useAuthStore.getState();
  if (!state.isAuthenticated && !state.user) {
    await state.checkAuth();
  }
  return useAuthStore.getState().isAuthenticated;
};

export const ensureRole = async (role: UserRole): Promise<boolean> => {
  const isAuthed = await ensureAuth();
  if (!isAuthed) {
    return false;
  }
  return hasRole(useAuthStore.getState().user, role);
};

export { LoginView, LogoutButton };
