import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { Alert, Platform } from 'react-native';
import {
  login as loginRequest,
  logoutSession,
  refreshSession,
  register as registerRequest,
} from '@/api/endpoints/auth';
import { setAuthTokenGetter, setAuthTokenRefresher, setUnauthorizedHandler } from '@/api/client';
import type { LoginRequest, RegisterRequest } from '@/api/types';
import {
  clearSession,
  getAccessToken,
  getRefreshToken,
  getStoredUser,
  saveSession,
} from './storage';
import {
  SessionManager,
  type SessionSnapshot,
  type DiscardReason,
  type LogoutOutcome,
} from './SessionManager';
import { LogoutGuardModal, type LogoutGuardState } from '@/components/auth/LogoutGuardModal';
import { database } from '@/database';
import { countPendingChanges, hasPendingChanges } from '@/database/pendingChanges';
import { setLocalWritesEnabled } from '@/database/localWrites';
import { syncDatabase } from '@/database/sync';
import { checkIsOnline } from '@/services/connectivity';
import { syncManager } from '@/services/syncService';

const OWNER_KEY = 'kedeia.databaseOwner';
const LOCKED_KEY = 'kedeia.reauthenticationRequired';

function confirmDiscard(reason: DiscardReason, count: number): Promise<boolean> {
  const message =
    count +
    ' cambios locales no se han enviado al servidor. Si los descartas, se borrarán de este dispositivo y no se podrán recuperar.' +
    (reason === 'unknownOwner'
      ? ' Estos datos pertenecen a una versión anterior y no podemos verificar su cuenta; no se enviarán automáticamente.'
      : '');
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(message));
  return new Promise((resolve) => {
    Alert.alert(
      'Hay cambios sin sincronizar',
      message,
      [
        {
          text: reason === 'logout' ? 'Cancelar y seguir trabajando' : 'Conservar sin entrar',
          style: 'cancel',
          onPress: () => resolve(false),
        },
        {
          text: reason === 'logout' ? 'Descartar cambios y cerrar sesión' : 'Descartar y continuar',
          style: 'destructive',
          onPress: () => resolve(true),
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

type AuthContextValue = SessionSnapshot & {
  isAuthenticated: boolean;
  login: (payload: LoginRequest) => Promise<void>;
  register: (payload: RegisterRequest) => Promise<void>;
  logout: () => Promise<LogoutOutcome>;
  forceLogout: () => Promise<void>;
  screensHidden: () => void;
};
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [logoutGuard, setLogoutGuard] = useState<LogoutGuardState>({ visible: false });
  const [isForcingLogout, setIsForcingLogout] = useState(false);

  const session = useMemo(
    () =>
      new SessionManager({
        readSession: async () => {
          const [token, refreshToken, user] = await Promise.all([
            getAccessToken(),
            getRefreshToken(),
            getStoredUser(),
          ]);
          return { token, refreshToken, user };
        },
        saveSession,
        clearSession,
        getOwner: () => database.localStorage.get<string>(OWNER_KEY),
        setOwner: (id) => database.localStorage.set(OWNER_KEY, id),
        setLocked: (locked) => database.localStorage.set(LOCKED_KEY, locked),
        isLocked: async () => (await database.localStorage.get<boolean>(LOCKED_KEY)) ?? false,
        countPending: () => countPendingChanges(database),
        hasUnsyncedChanges: () => hasPendingChanges(database),
        checkOnline: () => checkIsOnline(),
        synchronize: () => syncDatabase(),
        pause: () => syncManager.pause(),
        resume: () => syncManager.start(),
        waitForIdle: () => syncManager.waitForIdle(),
        stopAndWait: async () => {
          syncManager.stop();
          await syncManager.waitForIdle();
        },
        syncOnce: () => syncManager.flush(),
        resetDatabase: () => database.write(() => database.unsafeResetDatabase()),
        allowWrites: setLocalWritesEnabled,
        confirmDiscard,
        refreshTokens: refreshSession,
        revokeSession: logoutSession,
      }),
    [],
  );
  const snapshot = useSyncExternalStore(session.subscribe, session.getSnapshot);

  useEffect(() => {
    setAuthTokenGetter(() => session.getSnapshot().accessToken);
    setAuthTokenRefresher(() => session.refreshSession());
    setUnauthorizedHandler(() => {
      void session
        .invalidate()
        .catch((error) => console.warn('[session] Reauthentication failed', error));
    });
    void session.restore();
    return () => {
      setUnauthorizedHandler(null);
      setAuthTokenRefresher(null);
      setAuthTokenGetter(() => null);
      syncManager.stop();
      setLocalWritesEnabled(false);
    };
  }, [session]);

  const handleLogout = useCallback(async (): Promise<LogoutOutcome> => {
    const outcome = await session.logout();
    if (outcome.status === 'blocked_offline') {
      setLogoutGuard({ visible: true, reason: 'blocked_offline' });
    } else if (outcome.status === 'aborted_sync_error') {
      setLogoutGuard({
        visible: true,
        reason: 'aborted_sync_error',
        errorMessage: outcome.message,
      });
    } else {
      setLogoutGuard({ visible: false });
    }
    return outcome;
  }, [session]);

  const handleForceLogout = useCallback(async (): Promise<void> => {
    setIsForcingLogout(true);
    try {
      await session.forceLogout();
      setLogoutGuard({ visible: false });
    } finally {
      setIsForcingLogout(false);
    }
  }, [session]);

  const value = useMemo(
    () => ({
      ...snapshot,
      isAuthenticated: snapshot.phase === 'authenticated',
      login: async (payload: LoginRequest) => {
        await session.signIn(await loginRequest(payload));
      },
      register: async (payload: RegisterRequest) => {
        await session.signIn(await registerRequest(payload));
      },
      logout: handleLogout,
      forceLogout: handleForceLogout,
      screensHidden: session.screensHidden,
    }),
    [snapshot, session, handleLogout, handleForceLogout],
  );
  return (
    <AuthContext.Provider value={value}>
      {children}
      <LogoutGuardModal
        state={logoutGuard}
        isForcingLogout={isForcingLogout}
        onClose={() => setLogoutGuard({ visible: false })}
        onConfirmForceLogout={() => void handleForceLogout()}
      />
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
