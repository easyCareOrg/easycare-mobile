import { hasBootstrappedTable, loadTableLastSyncedAt } from './tableSyncMeta';

/** care_shifts wrappers over the generic per-table sync meta (see tableSyncMeta.ts). */

export function loadCareShiftsLastSyncedAt(
  userId: string,
  elderlyId: string,
): Promise<number | null> {
  return loadTableLastSyncedAt('care_shifts', userId, elderlyId);
}

export function hasBootstrappedCareShifts(): Promise<boolean> {
  return hasBootstrappedTable('care_shifts');
}
