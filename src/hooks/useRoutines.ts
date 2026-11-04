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

/** Routines of the signed-in user's elderly people (live), sorted by time. */
export function useRoutines(targetElderlyId?: string | null): RoutinesState {
  const scopeKey = useElderlyScopeKey();
  const activeElderly = useOptionalActiveElderly();
  const [loaded, setLoaded] = useState<{ key: string; records: Routine[] } | null>(null);

  useEffect(() => {
    const elderlyIds = idsFromScopeKey(scopeKey);
    if (scopeKey === null || elderlyIds.length === 0) {
      return undefined;
    }
    const subscription = database
      .get<Routine>('routines')
      .query(Q.where('elderly_id', Q.oneOf(elderlyIds)))
      .observeWithColumns(ROUTINE_COLUMNS)
      .subscribe((records) => setLoaded({ key: scopeKey, records }));
    return () => subscription.unsubscribe();
  }, [scopeKey]);

  const elderlyIds = idsFromScopeKey(scopeKey);
  const current = loaded?.key === scopeKey ? loaded : null;
  // Depends on the state object (new on every emission), not on the record
  // array: Watermelon may re-emit the same array with updated records.
  const routines = useMemo(() => [...(current?.records ?? [])].sort(byTime), [current]);

  const preferredId = targetElderlyId ?? activeElderly?.activeElderlyId ?? null;
  const resolvedElderlyId =
    preferredId && elderlyIds.includes(preferredId) ? preferredId : (elderlyIds[0] ?? null);

  return {
    routines: elderlyIds.length > 0 ? routines : [],
    elderlyId: resolvedElderlyId,
    isLoading: scopeKey === null || (elderlyIds.length > 0 && current === null),
  };
}
