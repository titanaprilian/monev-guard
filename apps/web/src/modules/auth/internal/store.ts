import { create } from 'zustand';
import type {
  User,
  VerifyCredentialsInput,
  RegisterInput,
} from '@repo/contracts';
import { api, setAccessToken } from '@/lib/api';

export interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  checkAuth: () => Promise<void>;
  login: (credentials: VerifyCredentialsInput) => Promise<boolean>;
  register: (credentials: RegisterInput) => Promise<boolean>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
}

function extractErrorMessage(errValue: unknown, fallback: string): string {
  if (typeof errValue === 'string') {
    return errValue;
  }
  if (typeof errValue !== 'object' || errValue === null) {
    return fallback;
  }
  if (
    'error' in errValue &&
    typeof errValue.error === 'object' &&
    errValue.error !== null &&
    'message' in errValue.error &&
    typeof errValue.error.message === 'string'
  ) {
    return errValue.error.message;
  }
  if ('message' in errValue && typeof errValue.message === 'string') {
    return errValue.message;
  }
  return fallback;
}

interface AuthApiResponse {
  data?:
    | {
        data?: {
          user: {
            id: string;
            name?: string;
            email: string;
            createdAt: string | Date;
          };
          tokens?: { accessToken?: string };
        };
      }
    | { error: { code: string; message: string } }
    | null;
  error?: { value?: unknown } | null;
}

async function runAuthRequest(
  set: (partial: Partial<AuthState>) => void,
  request: () => Promise<AuthApiResponse>,
  fallbackError: string
): Promise<boolean> {
  set({ isLoading: true, error: null });
  try {
    const res = await request();
    const responseData =
      res.data && typeof res.data === 'object' && 'data' in res.data
        ? res.data.data
        : undefined;

    if (responseData) {
      const rawUser = responseData.user;
      const user: User = {
        ...rawUser,
        createdAt: new Date(rawUser.createdAt),
      };
      const accessToken = responseData.tokens?.accessToken;
      if (accessToken) {
        setAccessToken(accessToken);
      }
      set({
        user,
        isAuthenticated: true,
        isLoading: false,
        error: null,
      });
      return true;
    }

    const errorMessage = extractErrorMessage(res.error?.value, fallbackError);
    setAccessToken(null);
    set({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      error: errorMessage,
    });
    return false;
  } catch (err: unknown) {
    const errorMessage =
      err instanceof Error ? err.message : 'An unexpected error occurred';
    setAccessToken(null);
    set({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      error: errorMessage,
    });
    return false;
  }
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,

  checkAuth: async () => {
    set({ isLoading: true, error: null });
    try {
      const res = await api.auth.me.get();

      if (res.data && 'data' in res.data && res.data.data) {
        const rawUser = res.data.data;
        const user: User = {
          ...rawUser,
          createdAt: new Date(rawUser.createdAt),
        };
        set({
          user,
          isAuthenticated: true,
          isLoading: false,
          error: null,
        });
      } else {
        setAccessToken(null);
        set({
          user: null,
          isAuthenticated: false,
          isLoading: false,
          error: null,
        });
      }
    } catch {
      setAccessToken(null);
      set({
        user: null,
        isAuthenticated: false,
        isLoading: false,
        error: null,
      });
    }
  },

  login: (credentials: VerifyCredentialsInput) =>
    runAuthRequest(set, () => api.auth.login.post(credentials), 'Login failed'),

  register: (credentials: RegisterInput) =>
    runAuthRequest(
      set,
      () => api.auth.register.post(credentials),
      'Registration failed'
    ),

  logout: async () => {
    try {
      await api.auth.logout.post({});
    } catch {
      // Ignore logout network errors
    }
    setAccessToken(null);
    set({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,
    });
  },

  logoutAll: async () => {
    try {
      await api.auth['logout-all'].post({});
    } catch {
      // Ignore logout network errors
    }
    setAccessToken(null);
    set({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,
    });
  },
}));
