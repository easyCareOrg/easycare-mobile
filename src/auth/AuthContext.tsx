import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { login as loginRequest, register as registerRequest } from '@/api/endpoints/auth';
import { setAuthTokenGetter, setUnauthorizedHandler } from '@/api/client';
import type { AuthResponse, AuthUser, LoginRequest, RegisterRequest } from '@/api/types';
import { clearSession, getAccessToken, getStoredUser, saveSession } from '@/auth/storage';
import { drainHandoverAudioUploads } from '@/services/handoverAudioUploadWorker';
import { runSyncSafe } from '@/services/syncService';

type AuthContextValue = {
  user: AuthUser | null;
  accessToken: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (payload: LoginRequest) => Promise<void>;
  register: (payload: RegisterRequest) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function toAuthUser(response: AuthResponse): AuthUser {
  return {
    userId: response.userId,
    email: response.email,
    firstName: response.firstName,
    lastName: response.lastName,
    role: response.role,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // The local database is never wiped: the next login finds what was there.
  // Screens filter routines/tasks by the signed-in user's elderly people.
  const logout = useCallback(async () => {
    await clearSession();
    setAccessToken(null);
    setUser(null);
  }, []);

  const applySession = useCallback(async (response: AuthResponse) => {
    const nextUser = toAuthUser(response);
    // Ensure Axios sees the token before the fire-and-forget sync starts.
    setAuthTokenGetter(() => response.accessToken);
    await saveSession(response.accessToken, nextUser);
    setAccessToken(response.accessToken);
    setUser(nextUser);
    void runSyncSafe().then(() => {
      void drainHandoverAudioUploads();
    });
  }, []);

  const login = useCallback(
    async (payload: LoginRequest) => {
      const response = await loginRequest(payload);
      await applySession(response);
    },
    [applySession],
  );

  const register = useCallback(
    async (payload: RegisterRequest) => {
      const response = await registerRequest(payload);
      await applySession(response);
    },
    [applySession],
  );

  useEffect(() => {
    setAuthTokenGetter(() => accessToken);
  }, [accessToken]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      void logout();
    });

    return () => setUnauthorizedHandler(null);
  }, [logout]);

  useEffect(() => {
    let cancelled = false;

    const timeoutId = setTimeout(() => {
      void (async () => {
        try {
          const [token, storedUser] = await Promise.all([getAccessToken(), getStoredUser()]);
          if (cancelled) {
            return;
          }

          if (token && storedUser) {
            setAuthTokenGetter(() => token);
            setAccessToken(token);
            setUser(storedUser);
            void runSyncSafe().then(() => {
              void drainHandoverAudioUploads();
            });
          }
        } finally {
          if (!cancelled) {
            setIsLoading(false);
          }
        }
      })();
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      accessToken,
      isLoading,
      isAuthenticated: Boolean(accessToken && user),
      login,
      register,
      logout,
    }),
    [user, accessToken, isLoading, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
