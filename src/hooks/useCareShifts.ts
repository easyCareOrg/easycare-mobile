import { useEffect, useMemo, useState } from 'react';
import { Q } from '@nozbe/watermelondb';
import { useAuth } from '@/auth/AuthContext';
import { useOptionalActiveElderly } from '@/context/ActiveElderlyContext';
import { database } from '@/database';
import { loadCareShiftsLastSyncedAt } from '@/database/careShiftsSyncMeta';
import type { CareShift, User } from '@/database/models';
import { careShiftToRecordLike } from '@/database/repositories/careShifts';
import { onDatabaseSynced } from '@/database/sync';
import { idsFromScopeKey, useElderlyScopeKey } from './useElderlyIds';

export const CARE_SHIFT_COLUMNS = [
  'elderly_id',
  'caregiver_id',
  'assignment_type',
  'start_date',
  'end_date',
  'week_days',
  'start_time',
  'end_time',
  'notes',
] as const;

export type CareShiftsState = {
  shifts: CareShift[];
  records: ReturnType<typeof careShiftToRecordLike>[];
  caregiversById: Map<string, User>;
  elderlyId: string | null;
  userId: string | null;
  lastSyncedAt: number | null;
  isLoading: boolean;
  /** True when a preferred/active id was requested but is outside the current membership scope. */
  accessDenied: boolean;
};

/** Live care shifts for the active elderly, scoped by signed-in user memberships. */
export function useCareShifts(targetElderlyId?: string | null): CareShiftsState {
  const { user } = useAuth();
  const scopeKey = useElderlyScopeKey();
  const activeElderly = useOptionalActiveElderly();
  const [loaded, setLoaded] = useState<{ key: string; records: CareShift[] } | null>(null);
  const [usersLoaded, setUsersLoaded] = useState<{ key: string; records: User[] } | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<{ key: string; value: number | null } | null>(
    null,
  );

  const elderlyIds = useMemo(() => idsFromScopeKey(scopeKey), [scopeKey]);
  const preferredId = targetElderlyId ?? activeElderly?.activeElderlyId ?? null;
  // Never fall back to another elderly when the requested/active id is missing or unauthorized.
  const resolvedElderlyId = preferredId && elderlyIds.includes(preferredId) ? preferredId : null;
  const accessDenied = Boolean(
    scopeKey !== null && preferredId && !elderlyIds.includes(preferredId),
  );

  const queryKey =
    !user || scopeKey === null || resolvedElderlyId === null
      ? null
      : `${user.userId}|${scopeKey}|${resolvedElderlyId}`;

  useEffect(() => {
    if (queryKey === null || resolvedElderlyId === null) {
      return undefined;
    }
    const subscription = database
      .get<CareShift>('care_shifts')
      .query(Q.where('elderly_id', resolvedElderlyId), Q.sortBy('start_date', Q.asc))
      .observeWithColumns([...CARE_SHIFT_COLUMNS])
      .subscribe((records) => setLoaded({ key: queryKey, records }));
    return () => subscription.unsubscribe();
  }, [queryKey, resolvedElderlyId]);

  // Drop previous person's rows immediately when the scope key no longer matches.
  const current = queryKey !== null && loaded?.key === queryKey ? loaded : null;
  const shifts = useMemo(() => current?.records ?? [], [current]);
  const records = useMemo(() => shifts.map(careShiftToRecordLike), [shifts]);

  const caregiverIds = useMemo(
    () => Array.from(new Set(shifts.map((shift) => shift.caregiverId))),
    [shifts],
  );
  const caregiverKey = caregiverIds.join(',');

  useEffect(() => {
    if (!queryKey || caregiverIds.length === 0) {
      return undefined;
    }
    const subscription = database
      .get<User>('users')
      .query(Q.where('id', Q.oneOf(caregiverIds)))
      .observeWithColumns(['first_name', 'last_name', 'email'])
      .subscribe((userRecords) =>
        setUsersLoaded({ key: `${queryKey}|${caregiverKey}`, records: userRecords }),
      );
    return () => subscription.unsubscribe();
  }, [queryKey, caregiverKey, caregiverIds]);

  const caregiversById = useMemo(() => {
    const map = new Map<string, User>();
    if (queryKey && usersLoaded?.key === `${queryKey}|${caregiverKey}`) {
      for (const record of usersLoaded.records) {
        map.set(record.id, record);
      }
    }
    return map;
  }, [queryKey, usersLoaded, caregiverKey]);

  useEffect(() => {
    if (!user || !resolvedElderlyId || !queryKey) {
      return undefined;
    }
    let cancelled = false;
    const scopeSyncKey = `${user.userId}|${resolvedElderlyId}`;
    const refresh = () => {
      void loadCareShiftsLastSyncedAt(user.userId, resolvedElderlyId).then((value) => {
        if (!cancelled) {
          setLastSyncedAt({ key: scopeSyncKey, value });
        }
      });
    };
    refresh();
    // Meta is persisted in syncDatabase before listeners run.
    const stop = onDatabaseSynced(() => refresh());
    return () => {
      cancelled = true;
      stop();
    };
  }, [user, resolvedElderlyId, queryKey]);

  const scopedLastSyncedAt =
    user && resolvedElderlyId && lastSyncedAt?.key === `${user.userId}|${resolvedElderlyId}`
      ? lastSyncedAt.value
      : null;

  return {
    shifts: resolvedElderlyId !== null ? shifts : [],
    records: resolvedElderlyId !== null ? records : [],
    caregiversById,
    elderlyId: resolvedElderlyId,
    userId: user?.userId ?? null,
    lastSyncedAt: scopedLastSyncedAt,
    accessDenied,
    isLoading:
      scopeKey === null ||
      (resolvedElderlyId !== null && current === null) ||
      (Boolean(user && resolvedElderlyId) &&
        lastSyncedAt?.key !== `${user?.userId}|${resolvedElderlyId}`),
  };
}
