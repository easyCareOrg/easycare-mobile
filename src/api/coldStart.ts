export type ColdStartSnapshot = {
  /** True when at least one request has been waiting longer than the cold-start threshold. */
  isWakingUp: boolean;
  /** Seconds elapsed since the slow request started waiting. */
  elapsedSeconds: number;
  /** Timestamp (ms) of the last confirmed HTTP response from the backend. */
  lastServerResponseAt: number | null;
};

export type ColdStartTrackerOptions = {
  /** Delay before considering an in-flight request to be hitting a cold start (default: 3500ms). */
  thresholdMs?: number;
  /** Time after which an idle server is assumed to have spun down again (default: 12 min). */
  awakeTtlMs?: number;
  /** Clock provider for deterministic testing. */
  now?: () => number;
};

const DEFAULT_THRESHOLD_MS = 3_500;
const DEFAULT_AWAKE_TTL_MS = 12 * 60 * 1_000;

export class ColdStartTracker {
  private readonly thresholdMs: number;
  private readonly awakeTtlMs: number;
  private readonly now: () => number;

  private snapshot: ColdStartSnapshot = {
    isWakingUp: false,
    elapsedSeconds: 0,
    lastServerResponseAt: null,
  };

  private listeners = new Set<() => void>();
  private inFlight = new Map<number, number>();
  private nextRequestId = 1;
  private thresholdTimer: ReturnType<typeof setTimeout> | null = null;
  private tickTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: ColdStartTrackerOptions = {}) {
    this.thresholdMs = options.thresholdMs ?? DEFAULT_THRESHOLD_MS;
    this.awakeTtlMs = options.awakeTtlMs ?? DEFAULT_AWAKE_TTL_MS;
    this.now = options.now ?? (() => Date.now());
  }

  getSnapshot = (): ColdStartSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Returns true when no backend response has been observed within the awake TTL window. */
  isServerLikelyCold(): boolean {
    const last = this.snapshot.lastServerResponseAt;
    if (last === null) return true;
    return this.now() - last > this.awakeTtlMs;
  }

  /** Call when an HTTP request is dispatched; returns a token to pass to `trackRequestEnd`. */
  trackRequestStart(): number {
    const id = this.nextRequestId++;
    const startedAt = this.now();
    this.inFlight.set(id, startedAt);
    this.scheduleThresholdCheck();
    return id;
  }

  /**
   * Call when an HTTP request settles.
   * @param id Token returned by `trackRequestStart`
   * @param reachedServer True if the backend returned any HTTP response (including 4xx/5xx)
   */
  trackRequestEnd(id: number, reachedServer: boolean): void {
    this.inFlight.delete(id);

    if (reachedServer) {
      this.clearTimers();
      this.update({
        isWakingUp: false,
        elapsedSeconds: 0,
        lastServerResponseAt: this.now(),
      });
      return;
    }

    if (this.inFlight.size === 0) {
      this.clearTimers();
      if (this.snapshot.isWakingUp || this.snapshot.elapsedSeconds !== 0) {
        this.update({
          isWakingUp: false,
          elapsedSeconds: 0,
        });
      }
    } else {
      this.scheduleThresholdCheck();
    }
  }

  reset(): void {
    this.inFlight.clear();
    this.clearTimers();
    this.update({
      isWakingUp: false,
      elapsedSeconds: 0,
      lastServerResponseAt: null,
    });
  }

  private oldestStartTime(): number | null {
    let oldest: number | null = null;
    for (const startedAt of this.inFlight.values()) {
      if (oldest === null || startedAt < oldest) {
        oldest = startedAt;
      }
    }
    return oldest;
  }

  private scheduleThresholdCheck(): void {
    if (this.snapshot.isWakingUp) return;
    const oldest = this.oldestStartTime();
    if (oldest === null) return;

    const elapsed = this.now() - oldest;
    if (elapsed >= this.thresholdMs) {
      this.enterWakingUp(oldest);
      return;
    }

    if (this.thresholdTimer) clearTimeout(this.thresholdTimer);
    this.thresholdTimer = setTimeout(() => {
      this.thresholdTimer = null;
      const currentOldest = this.oldestStartTime();
      if (currentOldest !== null) {
        this.enterWakingUp(currentOldest);
      }
    }, this.thresholdMs - elapsed);
  }

  private enterWakingUp(oldestStartTime: number): void {
    const elapsedSeconds = Math.max(1, Math.floor((this.now() - oldestStartTime) / 1_000));
    this.update({
      isWakingUp: true,
      elapsedSeconds,
    });

    if (!this.tickTimer) {
      this.tickTimer = setInterval(() => {
        const oldest = this.oldestStartTime();
        if (oldest === null) {
          this.clearTimers();
          return;
        }
        const nextElapsed = Math.max(1, Math.floor((this.now() - oldest) / 1_000));
        if (nextElapsed !== this.snapshot.elapsedSeconds) {
          this.update({ elapsedSeconds: nextElapsed });
        }
      }, 1_000);
    }
  }

  private clearTimers(): void {
    if (this.thresholdTimer) {
      clearTimeout(this.thresholdTimer);
      this.thresholdTimer = null;
    }
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  private update(patch: Partial<ColdStartSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    this.listeners.forEach((listener) => listener());
  }
}

export const coldStartTracker = new ColdStartTracker();
