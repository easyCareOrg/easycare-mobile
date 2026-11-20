import { useEffect, useMemo, useState } from 'react';
import { Q } from '@nozbe/watermelondb';
import { useAuth } from '@/auth/AuthContext';
import { useOptionalActiveElderly } from '@/context/ActiveElderlyContext';
import { database } from '@/database';
import type { Visit } from '@/database/models';
import { onDatabaseSynced } from '@/database/sync';
import { loadTableLastSyncedAt } from '@/database/tableSyncMeta';
import { idsFromScopeKey, useElderlyScopeKey } from './useElderlyIds';

/** `_status` is observed too, so "Pendiente de sincronizar" clears right after a sync. */
const VISIT_COLUMNS = [
  'title',
  'professional',
  'modality',
  'visit_date',
  'start_time',
  'end_time',
  'location',
  'attendee_id',
  'notes',
  '_status',
] as const;

export type VisitsState = {
  visits: Visit[];
  elderlyId: string | null;
  userId: string | null;
  /** Last successful download of the visits table for this account + elderly. */
  lastSyncedAt: number | null;
  isLoading: boolean;
};

/** Live visits of the active elderly, limited to the signed-in user's memberships. */
export function useVisits(): VisitsState {
  const { user } = useAuth();
  const scopeKey = useElderlyScopeKey();
  const activeElderly = useOptionalActiveElderly();
  const [loaded, setLoaded] = useState<{ key: string; records: Visit[] } | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<{ key: string; value: number | null } | null>(
    null,
  );

  const elderlyIds = useMemo(() => idsFromScopeKey(scopeKey), [scopeKey]);
  const preferredId = activeElderly?.activeElderlyId ?? null;
  // Never fall back to another elderly when the active id is outside the user's scope.
  const elderlyId = preferredId && elderlyIds.includes(preferredId) ? preferredId : null;
  const queryKey =
    !user || scopeKey === null || elderlyId === null
      ? null
      : `${user.userId}|${scopeKey}|${elderlyId}`;
  const syncKey = user && elderlyId ? `${user.userId}|${elderlyId}` : null;

  useEffect(() => {
    if (queryKey === null || elderlyId === null) {
      return undefined;
    }
    const subscription = database
      .get<Visit>('visits')
      .query(Q.where('elderly_id', elderlyId))
      .observeWithColumns([...VISIT_COLUMNS])
      .subscribe((records) => setLoaded({ key: queryKey, records }));
    return () => subscription.unsubscribe();
  }, [queryKey, elderlyId]);

  useEffect(() => {
    if (!user || !elderlyId || syncKey === null) {
      return undefined;
    }
    let cancelled = false;
    const refresh = () => {
      void loadTableLastSyncedAt('visits', user.userId, elderlyId).then((value) => {
        if (!cancelled) {
          setLastSyncedAt({ key: syncKey, value });
        }
      });
    };
    refresh();
    // The meta is written inside syncDatabase before listeners run.
    const stop = onDatabaseSynced(() => refresh());
    return () => {
      cancelled = true;
      stop();
    };
  }, [user, elderlyId, syncKey]);

  const current = queryKey !== null && loaded?.key === queryKey ? loaded : null;

  return {
    visits: current?.records ?? [],
    elderlyId,
    userId: user?.userId ?? null,
    lastSyncedAt: syncKey !== null && lastSyncedAt?.key === syncKey ? lastSyncedAt.value : null,
    isLoading:
      scopeKey === null ||
      (elderlyId !== null && current === null) ||
      (syncKey !== null && lastSyncedAt?.key !== syncKey),
  };
}
