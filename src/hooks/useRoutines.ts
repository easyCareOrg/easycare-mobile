import { useEffect, useMemo, useState } from 'react';
import { Q } from '@nozbe/watermelondb';
import { useOptionalActiveElderly } from '@/context/ActiveElderlyContext';
import { database } from '@/database';
import type { Routine } from '@/database/models';
import { idsFromScopeKey, useElderlyScopeKey } from './useElderlyIds';

/** Routine columns whose changes must re-render lists. */
export const ROUTINE_COLUMNS = [
  'title',
  'description',
  'scheduled_time',
  'is_critical',
  'recurrence',
  'specific_dates',
  'week_days',
  'month_day',
  'is_end_of_month',
  'start_date',
  'end_date',
];

export type RoutinesState = {
  routines: Routine[];
  /** Elderly person new routines belong to; null if the user has none on this device. */
  elderlyId: string | null;
  isLoading: boolean;
};

function byTime(a: Routine, b: Routine): number {
  const timeA = a.scheduledTime ?? '99:99';
  const timeB = b.scheduledTime ?? '99:99';
  return timeA === timeB ? a.title.localeCompare(b.title) : timeA.localeCompare(timeB);
}

/** Routines of the active elderly person (live), sorted by time. */
export function useRoutines(targetElderlyId?: string | null): RoutinesState {
  const scopeKey = useElderlyScopeKey();
  const activeElderly = useOptionalActiveElderly();
  const [loaded, setLoaded] = useState<{ key: string; records: Routine[] } | null>(null);

  const elderlyIds = useMemo(() => idsFromScopeKey(scopeKey), [scopeKey]);
  const preferredId = targetElderlyId ?? activeElderly?.activeElderlyId ?? null;
  const resolvedElderlyId =
    preferredId && elderlyIds.includes(preferredId) ? preferredId : (elderlyIds[0] ?? null);

  const queryKey =
    scopeKey === null || resolvedElderlyId === null ? null : `${scopeKey}|${resolvedElderlyId}`;

  useEffect(() => {
    if (queryKey === null || resolvedElderlyId === null) {
      return undefined;
    }
    const subscription = database
      .get<Routine>('routines')
      .query(Q.where('elderly_id', resolvedElderlyId))
      .observeWithColumns(ROUTINE_COLUMNS)
      .subscribe((records) => setLoaded({ key: queryKey, records }));
    return () => subscription.unsubscribe();
  }, [queryKey, resolvedElderlyId]);

  const current = queryKey !== null && loaded?.key === queryKey ? loaded : null;
  // Depends on the state object (new on every emission), not on the record
  // array: Watermelon may re-emit the same array with updated records.
  const routines = useMemo(() => [...(current?.records ?? [])].sort(byTime), [current]);

  return {
    routines: resolvedElderlyId !== null ? routines : [],
    elderlyId: resolvedElderlyId,
    isLoading: scopeKey === null || (resolvedElderlyId !== null && current === null),
  };
}
