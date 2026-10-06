import { synchronize } from '@nozbe/watermelondb/sync';
import { pullSync, pushSync } from '@/api/endpoints/sync';
import { database } from './index';

let syncInFlight: Promise<void> | null = null;

/**
 * Runs WatermelonDB synchronize() against the Spring pull/push endpoints.
 * Concurrent calls are coalesced into a single in-flight sync.
 */
export async function syncDatabase(): Promise<void> {
  if (syncInFlight) {
    return syncInFlight;
  }

  syncInFlight = (async () => {
    await synchronize({
      database,
      pullChanges: async ({ lastPulledAt }) => {
        const response = await pullSync(lastPulledAt ?? null);
        return {
          changes: response.changes,
          timestamp: response.timestamp,
        };
      },
      pushChanges: async ({ changes, lastPulledAt }) => {
        await pushSync(changes as Parameters<typeof pushSync>[0], lastPulledAt ?? null);
      },
    });
  })().finally(() => {
    syncInFlight = null;
  });

  return syncInFlight;
}
