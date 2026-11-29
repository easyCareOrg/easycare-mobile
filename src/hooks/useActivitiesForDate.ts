import { useEffect, useMemo, useState } from 'react';
import { Q } from '@nozbe/watermelondb';
import { useTranslation } from 'react-i18next';
import { useOptionalActiveElderly } from '@/context/ActiveElderlyContext';
import { database } from '@/database';
import type { DailyTask, Routine } from '@/database/models';
import { ensureTasksForDate } from '@/database/repositories/dailyTasks';
import { deleteExpiredRoutines } from '@/database/repositories/routines';
import {
  buildActivitiesForDate,
  type ActivityDayItem,
  type ActivityDayRelation,
} from '@/domain/activities';
import { idsFromScopeKey, useElderlyScopeKey } from './useElderlyIds';
import { ROUTINE_COLUMNS } from './useRoutines';
import { useToday } from './useToday';

export type ActivitiesForDateItem = ActivityDayItem<DailyTask, Routine>;

export type ActivitiesForDateState = {
  today: string;
  selectedDate: string;
  relation: ActivityDayRelation;
  elderlyId: string | null;
  hasElderly: boolean;
  items: ActivitiesForDateItem[];
  completedCount: number;
  totalCount: number;
  percent: number;
  isLoading: boolean;
  error: string | null;
};

const TASK_COLUMNS = ['status', 'title', 'routine_id', 'completed_at', 'notes', 'scheduled_date'];

type Loaded<T> = { key: string; records: T[] };

/**
 * Live daily objectives for any selected date (`past`, `today`, or `future`).
 * Always keeps today's task generation (and coordinator expired-routine cleanup) active.
 */
export function useActivitiesForDate({
  selectedDate,
  deleteExpiredRoutines: shouldDeleteExpired = false,
  targetElderlyId,
}: {
  selectedDate: string;
  deleteExpiredRoutines?: boolean;
  targetElderlyId?: string | null;
}): ActivitiesForDateState {
  const scopeKey = useElderlyScopeKey();
  const activeElderly = useOptionalActiveElderly();
  const { today, openCount } = useToday();
  const [tasks, setTasks] = useState<Loaded<DailyTask> | null>(null);
  const [routines, setRoutines] = useState<Loaded<Routine> | null>(null);
  const [generationFailed, setGenerationFailed] = useState(false);
  const { t } = useTranslation('activities');
  const fallbackTitle = t('fallbackTitle');

  const scopeIds = useMemo(() => idsFromScopeKey(scopeKey), [scopeKey]);
  const preferredId = targetElderlyId ?? activeElderly?.activeElderlyId ?? null;
  const resolvedElderlyId =
    preferredId && scopeIds.includes(preferredId) ? preferredId : (scopeIds[0] ?? null);

  const loadKey =
    scopeKey === null || resolvedElderlyId === null
      ? null
      : `${scopeKey}|${resolvedElderlyId}|${selectedDate}`;

  useEffect(() => {
    if (!resolvedElderlyId) {
      return;
    }
    const targetIds = [resolvedElderlyId];
    const removeExpired = shouldDeleteExpired
      ? deleteExpiredRoutines(targetIds, today)
      : Promise.resolve(0);
    removeExpired
      .then(() => ensureTasksForDate(targetIds, today))
      .then(
        () => setGenerationFailed(false),
        (generationError: unknown) => {
          console.warn('[activities] Could not update today tasks', generationError);
          setGenerationFailed(true);
        },
      );
  }, [resolvedElderlyId, today, openCount, shouldDeleteExpired]);

  useEffect(() => {
    if (loadKey === null || resolvedElderlyId === null) {
      return undefined;
    }
    const taskSubscription = database
      .get<DailyTask>('daily_tasks')
      .query(Q.where('elderly_id', resolvedElderlyId), Q.where('scheduled_date', selectedDate))
      .observeWithColumns(TASK_COLUMNS)
      .subscribe((records) => setTasks({ key: loadKey, records }));
    const routineSubscription = database
      .get<Routine>('routines')
      .query(Q.where('elderly_id', resolvedElderlyId))
      .observeWithColumns(ROUTINE_COLUMNS)
      .subscribe((records) => setRoutines({ key: loadKey, records }));
    return () => {
      taskSubscription.unsubscribe();
      routineSubscription.unsubscribe();
    };
  }, [resolvedElderlyId, selectedDate, loadKey]);

  const hasElderly = resolvedElderlyId !== null;
  const currentTasks = loadKey !== null && tasks?.key === loadKey ? tasks : null;
  const currentRoutines = loadKey !== null && routines?.key === loadKey ? routines : null;

  const summary = useMemo(
    () =>
      buildActivitiesForDate(
        selectedDate,
        today,
        currentRoutines?.records ?? [],
        currentTasks?.records ?? [],
        fallbackTitle,
      ),
    [selectedDate, today, currentRoutines, currentTasks, fallbackTitle],
  );

  return {
    today,
    selectedDate,
    relation: summary.relation,
    elderlyId: resolvedElderlyId,
    hasElderly,
    items: hasElderly ? summary.items : [],
    completedCount: hasElderly ? summary.completedCount : 0,
    totalCount: hasElderly ? summary.totalCount : 0,
    percent: hasElderly ? summary.percent : 0,
    isLoading:
      scopeKey === null || (hasElderly && (currentTasks === null || currentRoutines === null)),
    error: hasElderly && generationFailed ? t('errors.generateTodayFailed') : null,
  };
}
