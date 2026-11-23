import type { SyncSnapshot } from '@/sync/SyncManager';

/**
 * Phases for the elderly linking gate on Medicación / Tareas y visitas.
 * Pure so screens share the same decision and tests can cover it without UI.
 * Membership loading stays on each screen’s early return; this helper runs after that.
 */
export type ElderlyLinkingPhase =
  'active' | 'checking' | 'needs_connection' | 'sync_error' | 'inactive';

export type ElderlyLinkingInput = {
  activeElderlyId: string | null;
  connection: SyncSnapshot['connection'];
  status: SyncSnapshot['status'];
  lastSyncedAt: number | null;
};

/**
 * Decide what to show when the elderly profile may still be downloading.
 * A null lastSyncedAt is never a concluded “no link” during the first pull.
 * Invitation/inactive only after a successful sync for this device DB (lastSyncedAt set)
 * and the initial local membership query has finished empty.
 */
export function resolveElderlyLinkingStatus(input: ElderlyLinkingInput): ElderlyLinkingPhase {
  if (input.activeElderlyId) {
    return 'active';
  }

  if (input.lastSyncedAt != null) {
    return 'inactive';
  }

  if (input.connection === 'offline') {
    return 'needs_connection';
  }

  if (input.connection === 'unavailable' || input.status === 'error') {
    return 'sync_error';
  }

  // Includes transient idle before SyncManager.start and in-progress first download.
  return 'checking';
}
