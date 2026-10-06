import { apiPost } from '@/api/client';

export type SyncTableChanges = {
  created: Record<string, unknown>[];
  updated: Record<string, unknown>[];
  deleted: string[];
};

export type SyncChanges = Record<string, SyncTableChanges>;

export type PullSyncResponse = {
  changes: SyncChanges;
  timestamp: number;
};

export type PushSyncRequest = {
  changes: SyncChanges;
  lastPulledAt: number | null;
};

export function pullSync(lastPulledAt: number | null): Promise<PullSyncResponse> {
  return apiPost<PullSyncResponse>('/api/sync/pull', { lastPulledAt });
}

export async function pushSync(changes: SyncChanges, lastPulledAt: number | null): Promise<void> {
  await apiPost<null>('/api/sync/push', { changes, lastPulledAt } satisfies PushSyncRequest);
}
