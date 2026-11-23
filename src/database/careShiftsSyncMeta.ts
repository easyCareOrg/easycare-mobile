import {
  hasBootstrappedTable,
  loadTableLastSyncedAt,
  markTableBootstrapped,
  markTableSyncedForScope,
  saveTableLastSyncedAt,
} from './tableSyncMeta';

/** care_shifts wrappers over the generic per-table sync meta (see tableSyncMeta.ts). */

export function loadCareShiftsLastSyncedAt(
  userId: string,
  elderlyId: string,
): Promise<number | null> {
  return loadTableLastSyncedAt('care_shifts', userId, elderlyId);
}

export function saveCareShiftsLastSyncedAt(
  userId: string,
  elderlyId: string,
  syncedAt: number,
): Promise<void> {
  return saveTableLastSyncedAt('care_shifts', userId, elderlyId, syncedAt);
}

export function markCareShiftsSyncedForScope(
  userId: string,
  elderlyIds: readonly string[],
  syncedAt: number = Date.now(),
): Promise<void> {
  return markTableSyncedForScope('care_shifts', userId, elderlyIds, syncedAt);
}

export function hasBootstrappedCareShifts(): Promise<boolean> {
  return hasBootstrappedTable('care_shifts');
}

export function markCareShiftsBootstrapped(): Promise<void> {
  return markTableBootstrapped('care_shifts');
}
