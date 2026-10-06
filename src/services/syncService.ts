import { syncDatabase } from '@/database/sync';

/**
 * Network orchestration for offline-first sync.
 * Screens must not call Axios directly — use this service instead.
 */
export async function runSync(): Promise<void> {
  await syncDatabase();
}

export async function runSyncSafe(): Promise<boolean> {
  try {
    await syncDatabase();
    return true;
  } catch (error) {
    console.warn('[syncService] Sync failed', error);
    return false;
  }
}
