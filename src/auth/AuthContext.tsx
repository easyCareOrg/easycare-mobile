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
  loginWithGoogle as loginWithGoogleRequest,
  logoutSession,
  refreshSession,
  register as registerRequest,
} from '@/api/endpoints/auth';
import { deleteMyAccount } from '@/api/endpoints/onboarding';
import { setAuthTokenGetter, setAuthTokenRefresher, setUnauthorizedHandler } from '@/api/client';
import { isApiError } from '@/api/errors';
import type { AuthUser, LoginRequest, RegisterRequest } from '@/api/types';
import { signInWithGoogle, signOutGoogle } from '@/auth/googleSignIn';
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
import { database } from '@/database';
import { countPendingChanges, hasPendingChanges } from '@/database/pendingChanges';
import { setLocalWritesEnabled } from '@/database/localWrites';
import { syncDatabase } from '@/database/sync';
import { checkIsOnline } from '@/services/connectivity';
import { syncManager } from '@/services/syncService';
import {
  registerForPushNotifications,
  unregisterCurrentPushToken,
} from '@/services/pushNotifications';
import { clearDoseSyncNotices } from '@/sync/doseSyncNotices';

const OWNER_KEY = 'easycare.databaseOwner';
const LOCKED_KEY = 'easycare.reauthenticationRequired';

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

function confirmDeleteAccount(): Promise<boolean> {
  const message =
    'Se eliminará tu cuenta del servidor junto con los círculos e invitaciones que hayas creado, para que puedas volver a probar el onboarding desde cero. Esta acción no se puede deshacer.';
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(message));
  return new Promise((resolve) => {
    Alert.alert(
      '¿Borrar cuenta?',
      message,
      [
        {
          text: 'Cancelar',
          style: 'cancel',
          onPress: () => resolve(false),
        },
        {
          text: 'Borrar cuenta',
          style: 'destructive',
          onPress: () => resolve(true),
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

export type LogoutGuardState =
  | { visible: false }
  | {
      visible: true;
      reason: 'blocked_offline' | 'aborted_sync_error';
      errorMessage?: string;
    };

type AuthContextValue = SessionSnapshot & {
  isAuthenticated: boolean;
  isDeletingAccount: boolean;
  isForcingLogout: boolean;
  logoutGuard: LogoutGuardState;
  dismissLogoutGuard: () => void;
  login: (payload: LoginRequest) => Promise<void>;
  register: (payload: RegisterRequest) => Promise<void>;
  /** Returns false if the user cancelled the Google picker. */
  loginWithGoogle: () => Promise<boolean>;
  logout: () => Promise<LogoutOutcome>;
  forceLogout: () => Promise<void>;
  deleteAccount: (options?: { skipConfirm?: boolean }) => Promise<void>;
  screensHidden: () => void;
  /**
   * Updates the authenticated user/tokens without wiping local data.
   * Used to flip onboardingComplete after create-circle / accept-invitation.
   */
  updateAuthenticatedUser: (
    nextUser: AuthUser,
    tokens?: { accessToken: string; refreshToken?: string | null },
  ) => Promise<void>;
};
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [logoutGuard, setLogoutGuard] = useState<LogoutGuardState>({ visible: false });
  const [isForcingLogout, setIsForcingLogout] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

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
        stop: () => syncManager.stop(),
        stopAndWait: async () => {
          syncManager.stop();
          await syncManager.waitForIdle();
        },
        syncOnce: () => syncManager.flush(),
        resetDatabase: async () => {
          await database.write(() => database.unsafeResetDatabase());
          // The device no longer holds synced data: the emergency card must not show a stale time.
          await syncManager.forgetLastSync();
        },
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

  useEffect(() => {
    if (snapshot.phase !== 'authenticated') {
      return;
    }
    void registerForPushNotifications();
  }, [snapshot.phase]);

  const handleLogout = useCallback(async (): Promise<LogoutOutcome> => {
    try {
      await unregisterCurrentPushToken();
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
        clearDoseSyncNotices();
        setLogoutGuard({ visible: false });
        await signOutGoogle();
      }
      return outcome;
    } catch (error) {
      console.warn('[auth] Logout failed', error);
      setLogoutGuard({
        visible: true,
        reason: 'aborted_sync_error',
        errorMessage:
          error instanceof Error ? error.message : 'No se pudo completar el cierre de sesión.',
      });
      return {
        status: 'aborted_sync_error',
        message:
          error instanceof Error ? error.message : 'No se pudo completar el cierre de sesión.',
      };
    }
  }, [session]);

  const handleForceLogout = useCallback(async (): Promise<void> => {
    setIsForcingLogout(true);
    try {
      await unregisterCurrentPushToken();
      await session.forceLogout();
      clearDoseSyncNotices();
      await signOutGoogle();
      setLogoutGuard({ visible: false });
    } finally {
      setIsForcingLogout(false);
    }
  }, [session]);

  const handleDeleteAccount = useCallback(
    async (options?: { skipConfirm?: boolean }): Promise<void> => {
      if (!options?.skipConfirm) {
        const confirmed = await confirmDeleteAccount();
        if (!confirmed) {
          return;
        }
      }

      setIsDeletingAccount(true);
      try {
        syncManager.pause();
        await syncManager.waitForIdle();
        await deleteMyAccount();
        await session.forceLogout();
        await signOutGoogle();
        setLogoutGuard({ visible: false });
      } catch (error) {
        syncManager.start();
        const errorMessage = isApiError(error)
          ? error.message
          : error instanceof Error
            ? error.message
            : 'No se pudo eliminar la cuenta.';
        if (Platform.OS === 'web') {
          window.alert(errorMessage);
        } else {
          Alert.alert('No se pudo borrar la cuenta', errorMessage);
        }
      } finally {
        setIsDeletingAccount(false);
      }
    },
    [session],
  );

  const dismissLogoutGuard = useCallback(() => {
    setLogoutGuard({ visible: false });
  }, []);

  const value = useMemo(
    () => ({
      ...snapshot,
      isAuthenticated: snapshot.phase === 'authenticated',
      isDeletingAccount,
      isForcingLogout,
      logoutGuard,
      dismissLogoutGuard,
      login: async (payload: LoginRequest) => {
        clearDoseSyncNotices();
        await session.signIn(await loginRequest(payload));
      },
      register: async (payload: RegisterRequest) => {
        clearDoseSyncNotices();
        await session.signIn(await registerRequest(payload));
      },
      loginWithGoogle: async () => {
        const result = await signInWithGoogle();
        if (!result.ok) {
          if (result.cancelled) {
            return false;
          }
          throw new Error(result.message);
        }
        clearDoseSyncNotices();
        await session.signIn(await loginWithGoogleRequest({ idToken: result.idToken }));
        return true;
      },
      logout: handleLogout,
      forceLogout: handleForceLogout,
      deleteAccount: handleDeleteAccount,
      screensHidden: session.screensHidden,
      updateAuthenticatedUser: (
        nextUser: AuthUser,
        tokens?: { accessToken: string; refreshToken?: string | null },
      ) => session.updateAuthenticatedUser(nextUser, tokens),
    }),
    [
      snapshot,
      session,
      isDeletingAccount,
      isForcingLogout,
      logoutGuard,
      dismissLogoutGuard,
      handleLogout,
      handleForceLogout,
      handleDeleteAccount,
    ],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
