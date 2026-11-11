import { apiClient } from '@/api/client';
import { coldStartTracker } from '@/api/coldStart';
import { ApiError, isApiError } from '@/api/errors';
import type { HealthResponse } from '@/api/types';
import { database } from '@/database';
import { countPendingChanges } from '@/database/pendingChanges';
import { syncDatabase } from '@/database/sync';
import { SyncManager } from '@/sync/SyncManager';

export const syncManager = new SyncManager({
  countPending: () => countPendingChanges(database),
  checkConnection: async (signal) => {
    const timeout = coldStartTracker.isServerLikelyCold() ? 60_000 : 10_000;
    const { data } = await apiClient.get<HealthResponse>('/actuator/health', {
      signal,
      timeout,
    });
    if (data.status !== 'UP')
      throw new ApiError('Servidor no disponible.', { code: 'NETWORK_ERROR' });
  },
  synchronize: syncDatabase,
  classifyError: (error) => {
    if (isApiError(error) && error.isUnauthorized) return 'unauthorized';
    if (isApiError(error) && (error.isNetworkError || (error.status ?? 0) >= 500)) return 'network';
    return 'permanent';
  },
});

export async function runSync(): Promise<void> {
  if (!(await syncManager.requestSync()))
    throw new Error(syncManager.getSnapshot().error ?? 'La sincronización está pendiente.');
}

export function runSyncSafe(): Promise<boolean> {
  return syncManager.requestSync();
}
