export type SyncSnapshot = {
  connection: 'checking' | 'online' | 'offline' | 'unavailable';
  status: 'idle' | 'pending' | 'syncing' | 'synced' | 'error';
  pendingCount: number | null;
  /**
   * Device time (ms) of the last successful sync of this device. Persisted, so it survives
   * stop/pause and app restarts; only cleared when the local database is reset.
   */
  lastSyncedAt: number | null;
  error: string | null;
};

/** Device-local persistence for the last successful sync time. */
export type LastSyncStore = {
  load: () => Promise<number | null>;
  save: (syncedAt: number) => Promise<void>;
  clear: () => Promise<void>;
};

type SyncDependencies = {
  countPending: () => Promise<number>;
  checkConnection: (signal: AbortSignal) => Promise<void>;
  synchronize: (signal: AbortSignal) => Promise<void>;
  classifyError: (error: unknown) => 'network' | 'unauthorized' | 'permanent';
  lastSyncStore?: LastSyncStore;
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
  /** A successful sync finished since the last start(); drives 'synced' vs 'idle'. */
  private syncedSinceStart = false;
  /** Bumped on forgetLastSync() so a slow initial load cannot restore a wiped value. */
  private lastSyncEpoch = 0;
  private readonly lastSyncLoaded: Promise<void>;

  constructor(private readonly dependencies: SyncDependencies) {
    this.lastSyncLoaded = this.loadLastSync();
  }

  /** Resolves once the persisted last sync time has been read (or failed to). */
  whenLastSyncLoaded = (): Promise<void> => this.lastSyncLoaded;

  private async loadLastSync(): Promise<void> {
    const store = this.dependencies.lastSyncStore;
    if (!store) return;
    const epoch = this.lastSyncEpoch;
    try {
      const stored = await store.load();
      if (epoch !== this.lastSyncEpoch) return;
      if (typeof stored !== 'number' || !Number.isFinite(stored)) return;
      if (this.snapshot.lastSyncedAt !== null && this.snapshot.lastSyncedAt >= stored) return;
      this.update({ lastSyncedAt: stored });
    } catch {
      // Without a stored value the device is shown as never synced, which is the safe side.
    }
  }

  private recordLastSync(syncedAt: number): void {
    this.update({ lastSyncedAt: syncedAt });
    void this.dependencies.lastSyncStore?.save(syncedAt).catch(() => {});
  }

  /**
   * Records a successful sync that ran outside this manager (e.g. a direct `syncDatabase()` after a
   * REST write). Ignored while sync is stopped, so late results never reach a logged-out session.
   */
  markSynced(syncedAt: number = Date.now()): void {
    if (!this.enabled) return;
    if (this.snapshot.lastSyncedAt !== null && this.snapshot.lastSyncedAt >= syncedAt) return;
    this.recordLastSync(syncedAt);
  }

  /** The local database was reset (logout or account switch): the device has no synced data. */
  async forgetLastSync(): Promise<void> {
    this.lastSyncEpoch += 1;
    this.syncedSinceStart = false;
    this.update({ lastSyncedAt: null });
    await this.dependencies.lastSyncStore?.clear().catch(() => {});
  }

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
    this.syncedSinceStart = false;
    // lastSyncedAt is kept: it describes the data stored on this device, not this session.
    this.update({ status: 'idle', pendingCount: null, error: null });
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
            : this.syncedSinceStart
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
      const joined = this.inFlight;
      if (this.inFlightGeneration === this.generation && !this.abortController?.signal.aborted) {
        // Automatic callers can share the in-flight pass. Manual callers (e.g. chat send)
        // must follow up so writes that landed mid-sync are not stuck until the next poll.
        if (!manual) {
          return joined;
        }
        return joined.then(async (ok) => {
          if (!this.enabled || !this.active) return ok;
          if (this.inFlight) return this.requestSync(true);
          const remaining = await this.refreshPending();
          if (remaining && remaining > 0) return this.requestSync(true);
          return ok;
        });
      }
      await joined;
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
      this.syncedSinceStart = true;
      this.update({
        status: remaining ? 'pending' : 'synced',
        pendingCount: remaining,
        error: null,
      });
      this.recordLastSync(Date.now());
      retry = remaining > 0;
      return true;
    } catch (error) {
      if (!current()) return false;
      const kind = this.dependencies.classifyError(error);
      const detail =
        error instanceof Error && error.message.trim().length > 0 ? error.message.trim() : null;
      if (detail) {
        console.warn('[SyncManager] Sync failed', { phase, kind, detail, error });
      }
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
                : (detail ??
                  'No se pudo sincronizar. Los cambios pendientes se conservan en el dispositivo.'),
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
