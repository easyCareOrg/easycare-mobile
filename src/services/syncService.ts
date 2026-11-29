import { apiClient } from '@/api/client';
import { coldStartTracker } from '@/api/coldStart';
import { ApiError, isApiError } from '@/api/errors';
import type { HealthResponse } from '@/api/types';
import { database } from '@/database';
import { countPendingChanges } from '@/database/pendingChanges';
import { onDatabaseSynced, syncDatabase } from '@/database/sync';
import { t } from '@/i18n/core';
import { SyncManager } from '@/sync/SyncManager';

/** Device-local key; WatermelonDB wipes local storage together with the database on reset. */
export const LAST_SYNC_STORAGE_KEY = 'kedeia.sync.lastSuccessfulAt';

export const syncManager = new SyncManager({
  lastSyncStore: {
    load: async () => (await database.localStorage.get<number>(LAST_SYNC_STORAGE_KEY)) ?? null,
    save: (syncedAt) => database.localStorage.set(LAST_SYNC_STORAGE_KEY, syncedAt),
    clear: () => database.localStorage.remove(LAST_SYNC_STORAGE_KEY),
  },
  countPending: () => countPendingChanges(database),
  checkConnection: async (signal) => {
    const timeout = coldStartTracker.isServerLikelyCold() ? 60_000 : 10_000;
    const { data } = await apiClient.get<HealthResponse>('/actuator/health', {
      signal,
      timeout,
    });
    if (data.status !== 'UP')
      throw new ApiError(t('errors:network.serverUnavailable'), { code: 'NETWORK_ERROR' });
  },
  synchronize: syncDatabase,
  classifyError: (error) => {
    if (isApiError(error) && error.isUnauthorized) return 'unauthorized';
    if (isApiError(error) && (error.isNetworkError || (error.status ?? 0) >= 500)) return 'network';
    return 'permanent';
  },
});

// Direct syncDatabase() calls (e.g. after a REST write) also refresh the device's last sync time.
onDatabaseSynced((syncedAt) => syncManager.markSynced(syncedAt));

export async function runSync(): Promise<void> {
  if (!(await syncManager.requestSync()))
    throw new Error(syncManager.getSnapshot().error ?? t('errors:sync.pending'));
}

export function runSyncSafe(): Promise<boolean> {
  return syncManager.requestSync();
}
