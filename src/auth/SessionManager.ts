import type { AuthResponse, AuthUser } from '@/api/types';

export type SessionPhase = 'signedOut' | 'authenticated' | 'reauthRequired' | 'closing';
export type SessionSnapshot = {
  phase: SessionPhase;
  user: AuthUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  isLoading: boolean;
  isLoggingOut: boolean;
  message: string | null;
};

export type LogoutOutcome =
  | { status: 'completed' }
  | { status: 'blocked_offline' }
  | { status: 'aborted_sync_error'; message: string };

export type DiscardReason = 'logout' | 'otherAccount' | 'unknownOwner';
type Dependencies = {
  readSession: () => Promise<{
    token: string | null;
    refreshToken?: string | null;
    user: AuthUser | null;
  }>;
  saveSession: (token: string, user: AuthUser, refreshToken?: string | null) => Promise<void>;
  clearSession: () => Promise<void>;
  getOwner: () => Promise<string | undefined>;
  setOwner: (userId: string) => Promise<void>;
  setLocked: (locked: boolean) => Promise<void>;
  isLocked: () => Promise<boolean>;
  countPending: () => Promise<number>;
  hasUnsyncedChanges?: () => Promise<boolean>;
  checkOnline?: () => Promise<boolean>;
  synchronize?: () => Promise<void>;
  pause: () => void;
  resume?: () => void;
  waitForIdle?: () => Promise<void>;
  /** Abort/disable sync without awaiting in-flight work (safe from the refresher). */
  stop: () => void;
  /** stop() then wait until WatermelonDB sync is idle — use before ownership/DB changes. */
  stopAndWait: () => Promise<void>;
  syncOnce?: () => Promise<boolean>;
  resetDatabase: () => Promise<void>;
  allowWrites: (enabled: boolean) => void;
  confirmDiscard: (reason: DiscardReason, count: number) => Promise<boolean>;
  refreshTokens?: (refreshToken: string) => Promise<AuthResponse>;
  revokeSession?: (refreshToken: string | null) => Promise<void>;
};

function isAuthRejection(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const status = (error as { status?: unknown }).status;
  return status === 401 || status === 403;
}

function isNetworkFailure(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const candidate = error as { isNetworkError?: unknown; code?: unknown };
  return candidate.isNetworkError === true || candidate.code === 'NETWORK_ERROR';
}

function extractErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return 'No se pudieron subir los cambios pendientes al servidor. Se ha cancelado el cierre de sesión para proteger tus datos.';
}

function authUserFromResponse(response: AuthResponse): AuthUser {
  return {
    userId: response.userId,
    email: response.email,
    firstName: response.firstName,
    lastName: response.lastName,
    role: response.role,
    onboardingComplete: response.onboardingComplete,
  };
}

/** Authentication policy separated from React and the transport so logout races are testable. */
export class SessionManager {
  private snapshot: SessionSnapshot = {
    phase: 'signedOut',
    user: null,
    accessToken: null,
    refreshToken: null,
    isLoading: true,
    isLoggingOut: false,
    message: null,
  };
  private listeners = new Set<() => void>();
  private hidden: (() => void) | null = null;
  private transition: Promise<unknown> | null = null;
  private refreshInFlight: Promise<string | null> | null = null;
  /** Serializes invalidate so signIn cannot race clearSession/setLocked. */
  private invalidation: Promise<void> | null = null;

  constructor(private readonly dependencies: Dependencies) {}
  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  private update(patch: Partial<SessionSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.listeners.forEach((listener) => listener());
  }
  screensHidden = () => {
    this.hidden?.();
    this.hidden = null;
  };

  private hide(phase: 'closing' | 'reauthRequired'): Promise<void> {
    this.dependencies.allowWrites(false);
    this.hidden?.();
    return new Promise((resolve) => {
      this.hidden = resolve;
      this.update({ phase });
    });
  }

  private exclusive<T>(work: () => Promise<T>): Promise<T> {
    if (this.transition) {
      return this.transition as Promise<T>;
    }
    const current = work().finally(() => {
      this.transition = null;
    });
    this.transition = current;
    return current;
  }

  private async checkHasUnsyncedChanges(): Promise<boolean> {
    if (this.dependencies.hasUnsyncedChanges) {
      return this.dependencies.hasUnsyncedChanges();
    }
    return (await this.dependencies.countPending()) > 0;
  }

  private async checkIsOnline(): Promise<boolean> {
    if (this.dependencies.checkOnline) {
      return this.dependencies.checkOnline();
    }
    return true;
  }

  private async runSynchronize(): Promise<void> {
    if (this.dependencies.synchronize) {
      await this.dependencies.synchronize();
      return;
    }
    if (this.dependencies.syncOnce) {
      const ok = await this.dependencies.syncOnce();
      if (!ok) {
        throw new Error(
          'No se pudieron subir los cambios pendientes al servidor. Se ha cancelado el cierre de sesión.',
        );
      }
    }
  }

  async restore(): Promise<void> {
    try {
      const { token, refreshToken = null, user } = await this.dependencies.readSession();
      const owner = await this.dependencies.getOwner();
      const locked = await this.dependencies.isLocked();
      // Legacy databases can contain data from several accounts. Never infer ownership.
      if (token && user && owner === user.userId && !locked) {
        this.dependencies.allowWrites(true);
        this.update({ user, accessToken: token, refreshToken, phase: 'authenticated' });
      } else if (owner || token || refreshToken || user) {
        this.update({
          phase: 'reauthRequired',
          message: 'Inicia sesión para recuperar tus datos locales.',
        });
      }
    } catch {
      this.update({
        message: 'No se pudo restaurar la sesión. Los datos locales no se han borrado.',
      });
    } finally {
      this.update({ isLoading: false });
    }
  }

  async signIn(response: AuthResponse): Promise<void> {
    if (this.transition) throw new Error('Espera a que termine la operación de sesión.');
    if (this.snapshot.phase === 'authenticated') throw new Error('Ya hay una sesión iniciada.');
    // Finish any refresher-driven invalidation before ownership/token writes.
    if (this.invalidation) {
      await this.invalidation;
    }
    return this.exclusive(async () => {
      await this.dependencies.stopAndWait();
      const owner = await this.dependencies.getOwner();
      if (owner !== response.userId) {
        const pending = await this.dependencies.countPending();
        if (
          pending > 0 &&
          !(await this.dependencies.confirmDiscard(
            owner ? 'otherAccount' : 'unknownOwner',
            pending,
          ))
        ) {
          this.update({
            message:
              'Se han conservado los datos. Entra con su cuenta original o confirma su descarte.',
          });
          throw new Error(
            'Los datos locales pendientes se han conservado; no se ha cambiado de cuenta.',
          );
        }
        await this.dependencies.resetDatabase();
      }
      const user = authUserFromResponse(response);
      const refreshToken = response.refreshToken ?? null;
      await this.dependencies.setOwner(user.userId);
      await this.dependencies.setLocked(false);
      await this.dependencies.saveSession(response.accessToken, user, refreshToken);
      this.dependencies.allowWrites(true);
      this.update({
        phase: 'authenticated',
        user,
        accessToken: response.accessToken,
        refreshToken,
        message: null,
      });
    });
  }

  /**
   * Updates the in-memory and persisted auth user/tokens without resetting the local database.
   * Used after onboarding endpoints so RootNavigator can react to onboardingComplete.
   */
  async updateAuthenticatedUser(
    nextUser: AuthUser,
    tokens?: { accessToken: string; refreshToken?: string | null },
  ): Promise<void> {
    if (this.snapshot.phase !== 'authenticated') {
      throw new Error('No hay una sesión autenticada que actualizar.');
    }
    if (this.snapshot.user && this.snapshot.user.userId !== nextUser.userId) {
      throw new Error('No se puede cambiar de cuenta con updateAuthenticatedUser.');
    }

    const accessToken = tokens?.accessToken ?? this.snapshot.accessToken;
    if (!accessToken) {
      throw new Error('Falta el access token para actualizar la sesión.');
    }
    const refreshToken =
      tokens && 'refreshToken' in tokens
        ? (tokens.refreshToken ?? null)
        : this.snapshot.refreshToken;

    await this.dependencies.saveSession(accessToken, nextUser, refreshToken);
    this.update({
      user: nextUser,
      accessToken,
      refreshToken,
      message: null,
    });
  }

  refreshSession = (): Promise<string | null> => {
    if (this.refreshInFlight) {
      return this.refreshInFlight;
    }

    this.refreshInFlight = this.performRefresh().finally(() => {
      this.refreshInFlight = null;
    });
    return this.refreshInFlight;
  };

  private async performRefresh(): Promise<string | null> {
    if (this.snapshot.phase !== 'authenticated' && this.snapshot.phase !== 'closing') {
      return null;
    }

    const currentRefresh = this.snapshot.refreshToken;
    const currentUser = this.snapshot.user;
    if (!currentRefresh || !currentUser || !this.dependencies.refreshTokens) {
      await this.invalidate();
      return null;
    }

    try {
      const rotated = await this.dependencies.refreshTokens(currentRefresh);
      if (
        (this.snapshot.phase !== 'authenticated' && this.snapshot.phase !== 'closing') ||
        (this.snapshot.user && this.snapshot.user.userId !== rotated.userId)
      ) {
        return null;
      }

      const nextUser: AuthUser = {
        userId: rotated.userId,
        email: rotated.email ?? currentUser.email,
        firstName: rotated.firstName ?? currentUser.firstName,
        lastName: rotated.lastName ?? currentUser.lastName,
        role: rotated.role ?? null,
        onboardingComplete:
          typeof rotated.onboardingComplete === 'boolean'
            ? rotated.onboardingComplete
            : currentUser.onboardingComplete,
      };
      const nextRefresh = rotated.refreshToken ?? currentRefresh;
      await this.dependencies.saveSession(rotated.accessToken, nextUser, nextRefresh);
      this.update({
        user: nextUser,
        accessToken: rotated.accessToken,
        refreshToken: nextRefresh,
      });
      return rotated.accessToken;
    } catch (error) {
      if (isAuthRejection(error)) {
        await this.invalidate();
        return null;
      }
      throw error;
    }
  }

  invalidate = (): Promise<void> => {
    if (this.snapshot.phase !== 'authenticated' && this.snapshot.phase !== 'closing') {
      return this.invalidation ?? Promise.resolve();
    }
    if (this.invalidation) {
      return this.invalidation;
    }
    this.invalidation = this.runInvalidate().finally(() => {
      this.invalidation = null;
    });
    return this.invalidation;
  };

  /**
   * Locks the device and clears tokens without awaiting sync idle.
   * Waiting here deadlocks when sync's HTTP interceptor is blocked on this refresh.
   */
  private async runInvalidate(): Promise<void> {
    this.dependencies.pause();
    const hidden = this.hide('reauthRequired');
    this.update({
      accessToken: null,
      refreshToken: null,
      user: null,
      isLoggingOut: false,
      message:
        'Tu sesión ha caducado. Vuelve a entrar con la misma cuenta; los pendientes se conservan.',
    });
    await this.dependencies.setLocked(true);
    await this.dependencies.clearSession();
    await hidden;
    // Abort/disable only — signIn/logout still stopAndWait before ownership or DB reset.
    this.dependencies.stop();
  }

  private restoreActiveSession(previous: SessionSnapshot, message: string | null = null): void {
    const expired = this.snapshot.accessToken === null && previous.accessToken !== null;
    const phase = expired ? 'reauthRequired' : previous.phase;
    const writable = phase === 'authenticated';
    this.dependencies.allowWrites(writable);
    if (writable) {
      this.dependencies.resume?.();
    }
    this.update({
      phase,
      isLoggingOut: false,
      message: message ?? this.snapshot.message,
    });
  }

  private async completeLogout(
    previous: SessionSnapshot,
    revokeRemote: boolean,
  ): Promise<LogoutOutcome> {
    await this.hide('closing');
    await this.dependencies.stopAndWait();

    if (revokeRemote && this.dependencies.revokeSession) {
      const tokenToRevoke = this.snapshot.refreshToken ?? previous.refreshToken;
      if (tokenToRevoke) {
        try {
          await this.dependencies.revokeSession(tokenToRevoke);
        } catch (error) {
          console.warn('[session] Failed to revoke refresh token on logout', error);
        }
      }
    }

    await this.dependencies.resetDatabase();
    await this.dependencies.clearSession();
    this.update({
      phase: 'signedOut',
      user: null,
      accessToken: null,
      refreshToken: null,
      isLoggingOut: false,
      message: null,
    });
    return { status: 'completed' };
  }

  logout = (): Promise<LogoutOutcome> =>
    this.exclusive(async (): Promise<LogoutOutcome> => {
      const previous = this.snapshot;
      this.update({ isLoggingOut: true, message: null });
      this.dependencies.allowWrites(false);
      this.dependencies.pause();
      await this.dependencies.waitForIdle?.();

      const hasPending = await this.checkHasUnsyncedChanges();
      const online = await this.checkIsOnline();

      // 1. Sin conexión (offline)
      if (!online) {
        if (!hasPending) {
          return this.completeLogout(previous, false);
        }
        this.restoreActiveSession(previous);
        return { status: 'blocked_offline' };
      }

      // 2. Con conexión (online)
      if (hasPending) {
        if (!previous.accessToken) {
          this.restoreActiveSession(
            previous,
            'Inicia sesión para sincronizar tus cambios pendientes antes de salir.',
          );
          return {
            status: 'aborted_sync_error',
            message: 'Tu sesión había caducado y hay cambios pendientes sin sincronizar.',
          };
        }

        try {
          await this.runSynchronize();
        } catch (error) {
          if (isNetworkFailure(error)) {
            this.restoreActiveSession(previous);
            return { status: 'blocked_offline' };
          }
          const errorMessage = extractErrorMessage(error);
          this.restoreActiveSession(
            previous,
            'No se pudo sincronizar antes de salir. Los cambios pendientes se conservan.',
          );
          return {
            status: 'aborted_sync_error',
            message: errorMessage,
          };
        }

        const stillPending = await this.checkHasUnsyncedChanges();
        if (stillPending) {
          const pendingMessage =
            'Quedan registros pendientes que no se han podido subir al servidor. Se ha cancelado el cierre de sesión.';
          this.restoreActiveSession(previous, pendingMessage);
          return {
            status: 'aborted_sync_error',
            message: pendingMessage,
          };
        }
      }

      return this.completeLogout(previous, true);
    }).catch(async (error): Promise<LogoutOutcome> => {
      this.dependencies.allowWrites(false);
      this.dependencies.pause();
      await this.dependencies.setLocked(true).catch(() => {});
      await this.dependencies.clearSession().catch(() => {});
      this.update({
        phase: 'reauthRequired',
        accessToken: null,
        refreshToken: null,
        user: null,
        isLoggingOut: false,
        message:
          'No se pudo completar el cierre. Los datos locales se conservan hasta poder comprobarlos.',
      });
      console.warn('[session] Logout could not finish', error);
      return {
        status: 'aborted_sync_error',
        message: 'No se pudo completar el cierre de sesión.',
      };
    });

  /**
   * Emergency logout after double confirmation: forcibly resets the local database
   * and clears credentials even when unsynced changes exist.
   */
  forceLogout = (): Promise<void> =>
    this.exclusive(async () => {
      const previous = this.snapshot;
      this.update({ isLoggingOut: true, message: null });
      this.dependencies.pause();
      const online = await this.checkIsOnline();
      await this.completeLogout(previous, online);
    }).catch(async (error) => {
      this.dependencies.allowWrites(false);
      this.dependencies.pause();
      await this.dependencies.setLocked(true).catch(() => {});
      await this.dependencies.clearSession().catch(() => {});
      this.update({
        phase: 'reauthRequired',
        accessToken: null,
        refreshToken: null,
        user: null,
        isLoggingOut: false,
        message:
          'No se pudo completar el cierre forzoso. Los datos locales se conservan hasta poder comprobarlos.',
      });
      console.warn('[session] Force logout could not finish', error);
    });
}
