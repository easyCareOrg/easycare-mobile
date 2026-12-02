import type { Model } from '@nozbe/watermelondb';
import { t } from '@/i18n/core';
import { database } from './index';

let enabled = false;
/** Bumped on login/logout enable toggles. */
let generation = 0;
/**
 * Bumped when the active care person (or signed-in user) changes.
 * Stale Alert/form callbacks keep an old contextGeneration and must be rejected.
 */
let contextGeneration = 0;
let activeWriteContext: { userId: string; elderlyId: string } | null = null;

/** Captured when a form/confirm dialog opens. */
export type LocalWriteToken = {
  generation: number;
  contextGeneration: number;
  userId: string;
  elderlyId: string;
};

/** In-flight UI callbacks cannot enqueue writes after logout or into a new account. */
export function setLocalWritesEnabled(value: boolean): void {
  enabled = value;
  generation += 1;
  if (!value) {
    activeWriteContext = null;
    contextGeneration += 1;
  }
}

/**
 * ActiveElderlyProvider publishes the live user+elderly. Changing person invalidates
 * tokens even when the session generation stays the same.
 */
export function setLocalWriteContext(next: { userId: string; elderlyId: string } | null): void {
  const same =
    (activeWriteContext === null && next === null) ||
    (activeWriteContext !== null &&
      next !== null &&
      activeWriteContext.userId === next.userId &&
      activeWriteContext.elderlyId === next.elderlyId);
  if (same) {
    return;
  }
  activeWriteContext = next;
  contextGeneration += 1;
}

export function getLocalWriteGeneration(): number {
  return generation;
}

export function getLocalWriteContextGeneration(): number {
  return contextGeneration;
}

export function captureLocalWriteToken(userId: string, elderlyId: string): LocalWriteToken {
  return { generation, contextGeneration, userId, elderlyId };
}

/**
 * Validates against the LIVE write context, not against caller-supplied ids.
 * A stale Alert callback that still holds tokenA + argsA is rejected after the
 * active elderly switches to B, because contextGeneration / activeWriteContext changed.
 */
export function assertLocalWriteToken(token: LocalWriteToken): void {
  if (!enabled) {
    throw new Error(t('errors:localWrite.signInBeforeSaving'));
  }
  if (token.generation !== generation) {
    throw new Error(t('errors:localWrite.sessionChanged'));
  }
  if (token.contextGeneration !== contextGeneration) {
    throw new Error(t('errors:localWrite.careContextChanged'));
  }
  if (
    !activeWriteContext ||
    token.userId !== activeWriteContext.userId ||
    token.elderlyId !== activeWriteContext.elderlyId
  ) {
    throw new Error(t('errors:localWrite.careContextChanged'));
  }
}

export function writeLocal<T>(work: () => Promise<T>): Promise<T> {
  const current = generation;
  if (!enabled) return Promise.reject(new Error(t('errors:localWrite.signInBeforeSaving')));
  return database.write(async () => {
    if (!enabled || current !== generation) throw new Error(t('errors:localWrite.sessionChanged'));
    return work();
  });
}

/**
 * Same as writeLocal, but rejects when the captured form token no longer matches
 * the live care context (stale Alert/confirm after switching person/account).
 */
export function writeLocalWithToken<T>(token: LocalWriteToken, work: () => Promise<T>): Promise<T> {
  assertLocalWriteToken(token);
  const sessionGen = token.generation;
  const contextGen = token.contextGeneration;
  return database.write(async () => {
    if (!enabled || sessionGen !== generation)
      throw new Error(t('errors:localWrite.sessionChanged'));
    if (contextGen !== contextGeneration)
      throw new Error(t('errors:localWrite.careContextChanged'));
    if (
      !activeWriteContext ||
      token.userId !== activeWriteContext.userId ||
      token.elderlyId !== activeWriteContext.elderlyId
    ) {
      throw new Error(t('errors:localWrite.careContextChanged'));
    }
    return work();
  });
}

/**
 * Updates a WatermelonDB record without marking an already-synced row as dirty for push.
 * Must capture sync metadata BEFORE `record.update()`, because `Model.prepareUpdate()`
 * mutates `updated_at`, `_status`, and `_changed` before invoking the updater callback.
 */
export async function updatePreservingSyncStatus<T extends Model>(
  record: T,
  updater: (record: T) => void,
): Promise<T> {
  const rawBefore = record._raw as Record<string, unknown>;
  const wasSynced = record._raw._status === 'synced';
  const prevChanged = record._raw._changed;
  const prevUpdatedAt = rawBefore.updated_at;
  return record.update((r) => {
    updater(r);
    if (wasSynced) {
      r._raw._status = 'synced';
      r._raw._changed = prevChanged;
      if (prevUpdatedAt !== undefined) {
        (r._raw as Record<string, unknown>).updated_at = prevUpdatedAt;
      }
    }
  });
}
