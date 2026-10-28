export type SyncSnapshot = {
  connection: 'checking' | 'online' | 'offline' | 'unavailable';
  status: 'idle' | 'pending' | 'syncing' | 'synced' | 'error';
  pendingCount: number | null;
  lastSyncedAt: number | null;
  error: string | null;
};

type SyncDependencies = {
  countPending: () => Promise<number>;
  checkConnection: (signal: AbortSignal) => Promise<void>;
  synchronize: (signal: AbortSignal) => Promise<void>;
  classifyError: (error: unknown) => 'network' | 'unauthorized' | 'permanent';
};

const CHANGE_DEBOUNCE_MS = 500;
const INITIAL_RETRY_MS = 5_000;
const MAX_RETRY_MS = 60_000;

/** One owner for sync state, retries and cancellation, independent of React screens. */
export class SyncManager {
  private snapshot: SyncSnapshot = {
    connection: 'checking',
    status: 'idle',
    pendingCount: null,
    lastSyncedAt: null,
    error: null,
  };
  private listeners = new Set<() => void>();
  private enabled = false;
  private active = true;
  private networkConnected: boolean | null = null;
  private generation = 0;
  private inFlight: Promise<boolean> | null = null;
  private inFlightGeneration = 0;
  private abortController: AbortController | null = null;
  private changeTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryDelay = INITIAL_RETRY_MS;
  private automaticBlocked = false;
  private paused = false;

  constructor(private readonly dependencies: SyncDependencies) {}

  getSnapshot = (): SyncSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private update(patch: Partial<SyncSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  start(): void {
    this.paused = false;
    if (this.enabled) {
      void this.requestSync(false);
      return;
    }
    this.enabled = true;
    this.generation += 1;
    this.retryDelay = INITIAL_RETRY_MS;
    this.automaticBlocked = false;
    void this.requestSync(false);
  }

  pause(): void {
    this.paused = true;
    this.clearTimers();
  }

  async flush(): Promise<boolean> {
    this.enabled = true;
    const result = await this.requestSync(true);
    this.pause();
    return result;
  }

  stop(): void {
    this.enabled = false;
    this.generation += 1;
    this.clearTimers();
    this.abortController?.abort();
    this.update({ status: 'idle', pendingCount: null, lastSyncedAt: null, error: null });
  }

  /** Account changes must wait for WatermelonDB to finish applying any remote batch. */
  async waitForIdle(): Promise<void> {
    await this.inFlight;
  }

  setActive(active: boolean): void {
    this.active = active;
    if (active) {
      void this.requestSync(false);
    } else {
      this.clearTimers();
    }
  }

  setNetworkConnected(connected: boolean | null): void {
    const previous = this.networkConnected;
    this.networkConnected = connected;
    if (connected === false) {
      this.clearRetry();
      this.abortController?.abort();
      this.update({
        connection: 'offline',
        status: this.snapshot.pendingCount ? 'pending' : 'idle',
        error: null,
      });
      void this.refreshPending();
    } else if (previous !== connected || this.snapshot.connection === 'offline') {
      this.update({ connection: 'checking' });
      this.clearRetry();
      void this.requestSync(false);
    }
  }

  /** Includes tombstones; changes arriving during a sync are checked again on completion. */
  notifyLocalChanges(): void {
    if (!this.enabled || !this.active || this.paused) return;
    this.automaticBlocked = false;
    if (this.snapshot.status === 'synced') {
      this.update({ status: 'pending', pendingCount: null });
    }
    if (this.changeTimer) clearTimeout(this.changeTimer);
    this.changeTimer = setTimeout(() => {
      this.changeTimer = null;
      void this.refreshPending().then((count) => {
        if (count && !this.retryTimer) void this.requestSync(false);
      });
    }, CHANGE_DEBOUNCE_MS);
  }

  poll(): void {
    if (!this.retryTimer) void this.requestSync(false);
  }

  private async refreshPending(): Promise<number | null> {
    const generation = this.generation;
    if (!this.enabled) return null;
    try {
      const count = await this.dependencies.countPending();
      if (generation !== this.generation) return null;
      const status =
        this.snapshot.status === 'syncing' || this.snapshot.status === 'error'
          ? this.snapshot.status
          : count > 0
            ? 'pending'
            : this.snapshot.lastSyncedAt
              ? 'synced'
              : 'idle';
      this.update({ pendingCount: count, status });
      return count;
    } catch {
      if (generation === this.generation) {
        this.update({
          status: 'error',
          pendingCount: null,
          error: 'No se pudo comprobar el almacenamiento local.',
        });
      }
      return null;
    }
  }

  requestSync = async (manual = true): Promise<boolean> => {
    if (!this.enabled || !this.active) return false;
    if (!manual && (this.paused || this.automaticBlocked)) return false;
    if (manual) this.automaticBlocked = false;
    if (this.networkConnected === false) {
      await this.refreshPending();
      return false;
    }
    if (this.inFlight) {
      if (this.inFlightGeneration === this.generation && !this.abortController?.signal.aborted) {
        return this.inFlight;
      }
      await this.inFlight;
      return this.requestSync(manual);
    }

    this.clearRetry();
    const generation = this.generation;
    const controller = new AbortController();
    this.abortController = controller;
    this.inFlightGeneration = generation;
    this.inFlight = this.performSync(generation, controller.signal).finally(() => {
      this.inFlight = null;
      this.abortController = null;
    });
    return this.inFlight;
  };

  private async performSync(generation: number, signal: AbortSignal): Promise<boolean> {
    const current = () => generation === this.generation && !signal.aborted;
    let retry = false;
    let phase: 'storage' | 'network' | 'sync' = 'storage';
    try {
      this.update({ status: 'syncing', error: null });
      const pendingCount = await this.dependencies.countPending();
      if (!current()) return false;
      this.update({ pendingCount });
      phase = 'network';
      await this.dependencies.checkConnection(signal);
      if (!current()) return false;
      this.update({ connection: 'online' });
      phase = 'sync';
      await this.dependencies.synchronize(signal);
      if (!current()) return false;
      phase = 'storage';
      const remaining = await this.dependencies.countPending();
      if (!current()) return false;
      this.retryDelay = INITIAL_RETRY_MS;
      this.update({
        status: remaining ? 'pending' : 'synced',
        pendingCount: remaining,
        lastSyncedAt: Date.now(),
        error: null,
      });
      retry = remaining > 0;
      return true;
    } catch (error) {
      if (!current()) return false;
      const kind = this.dependencies.classifyError(error);
      this.update({
        connection: kind === 'network' ? 'unavailable' : this.snapshot.connection,
        status: 'error',
        error:
          phase === 'storage'
            ? 'No se pudo comprobar el almacenamiento local.'
            : kind === 'unauthorized'
              ? 'Inicia sesión de nuevo para sincronizar.'
              : kind === 'network'
                ? 'No se pudo conectar con el servidor. Se reintentará automáticamente.'
                : 'No se pudo sincronizar. Los cambios pendientes se conservan en el dispositivo.',
      });
      await this.refreshPending();
      retry = kind === 'network';
      this.automaticBlocked = kind !== 'network';
      if (kind === 'unauthorized') this.enabled = false;
      return false;
    } finally {
      if (current() && this.enabled && this.active && !this.paused && retry) {
        const delay = this.snapshot.status === 'pending' ? CHANGE_DEBOUNCE_MS : this.retryDelay;
        this.retryDelay = Math.min(this.retryDelay * 2, MAX_RETRY_MS);
        this.retryTimer = setTimeout(() => {
          this.retryTimer = null;
          void this.requestSync(false);
        }, delay);
      }
    }
  }

  private clearRetry(): void {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }

  private clearTimers(): void {
    this.clearRetry();
    if (this.changeTimer) clearTimeout(this.changeTimer);
    this.changeTimer = null;
  }
}
