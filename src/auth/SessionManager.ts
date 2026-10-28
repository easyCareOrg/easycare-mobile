import type { AuthResponse, AuthUser } from '@/api/types';

export type SessionPhase = 'signedOut' | 'authenticated' | 'reauthRequired' | 'closing';
export type SessionSnapshot = {
  phase: SessionPhase;
  user: AuthUser | null;
  accessToken: string | null;
  isLoading: boolean;
  message: string | null;
};

export type DiscardReason = 'logout' | 'otherAccount' | 'unknownOwner';
type Dependencies = {
  readSession: () => Promise<{ token: string | null; user: AuthUser | null }>;
  saveSession: (token: string, user: AuthUser) => Promise<void>;
  clearSession: () => Promise<void>;
  getOwner: () => Promise<string | undefined>;
  setOwner: (userId: string) => Promise<void>;
  setLocked: (locked: boolean) => Promise<void>;
  isLocked: () => Promise<boolean>;
  countPending: () => Promise<number>;
  pause: () => void;
  stopAndWait: () => Promise<void>;
  syncOnce: () => Promise<boolean>;
  resetDatabase: () => Promise<void>;
  allowWrites: (enabled: boolean) => void;
  confirmDiscard: (reason: DiscardReason, count: number) => Promise<boolean>;
};

/** Authentication policy separated from React and the transport so logout races are testable. */
export class SessionManager {
  private snapshot: SessionSnapshot = {
    phase: 'signedOut',
    user: null,
    accessToken: null,
    isLoading: true,
    message: null,
  };
  private listeners = new Set<() => void>();
  private hidden: (() => void) | null = null;
  private transition: Promise<void> | null = null;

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

  private exclusive(work: () => Promise<void>): Promise<void> {
    if (this.transition) return this.transition;
    this.transition = work().finally(() => {
      this.transition = null;
    });
    return this.transition;
  }

  async restore(): Promise<void> {
    try {
      const { token, user } = await this.dependencies.readSession();
      const owner = await this.dependencies.getOwner();
      const locked = await this.dependencies.isLocked();
      // Legacy databases can contain data from several accounts. Never infer ownership.
      if (token && user && owner === user.userId && !locked) {
        this.dependencies.allowWrites(true);
        this.update({ user, accessToken: token, phase: 'authenticated' });
      } else if (owner || token || user) {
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
      const user: AuthUser = {
        userId: response.userId,
        email: response.email,
        firstName: response.firstName,
        lastName: response.lastName,
        role: response.role,
      };
      await this.dependencies.setOwner(user.userId);
      await this.dependencies.setLocked(false);
      await this.dependencies.saveSession(response.accessToken, user);
      this.dependencies.allowWrites(true);
      this.update({
        phase: 'authenticated',
        user,
        accessToken: response.accessToken,
        message: null,
      });
    });
  }

  invalidate = async (): Promise<void> => {
    if (this.snapshot.phase !== 'authenticated' && this.snapshot.phase !== 'closing') return;
    this.dependencies.pause();
    const hidden = this.hide('reauthRequired');
    this.update({
      accessToken: null,
      user: null,
      message:
        'Tu sesión ha caducado. Vuelve a entrar con la misma cuenta; los pendientes se conservan.',
    });
    await this.dependencies.setLocked(true);
    await this.dependencies.clearSession();
    await hidden;
    await this.dependencies.stopAndWait();
  };

  logout = (): Promise<void> =>
    this.exclusive(async () => {
      const previous = this.snapshot;
      this.dependencies.pause();
      await this.hide('closing');
      await this.dependencies.stopAndWait();
      // A voluntary logout gets one bounded attempt, retaining credentials only for that attempt.
      if (previous.accessToken) await this.dependencies.syncOnce();
      const count = await this.dependencies.countPending();
      if (count > 0 && !(await this.dependencies.confirmDiscard('logout', count))) {
        const expired = this.snapshot.accessToken === null && previous.accessToken !== null;
        const phase = expired ? 'reauthRequired' : previous.phase;
        this.dependencies.allowWrites(phase === 'authenticated');
        this.update({ phase, message: 'Cierre cancelado. Los datos pendientes se conservan.' });
        return;
      }
      await this.dependencies.stopAndWait();
      await this.dependencies.resetDatabase();
      await this.dependencies.clearSession();
      this.update({ phase: 'signedOut', user: null, accessToken: null, message: null });
    }).catch(async (error) => {
      this.dependencies.allowWrites(false);
      this.dependencies.pause();
      await this.dependencies.setLocked(true).catch(() => {});
      await this.dependencies.clearSession().catch(() => {});
      this.update({
        phase: 'reauthRequired',
        accessToken: null,
        user: null,
        message:
          'No se pudo completar el cierre. Los datos locales se conservan hasta poder comprobarlos.',
      });
      console.warn('[session] Logout could not finish', error);
    });
}
