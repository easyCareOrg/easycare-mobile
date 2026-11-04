import { useEffect, useMemo, useState } from 'react';
import { Q } from '@nozbe/watermelondb';
import { useOptionalActiveElderly } from '@/context/ActiveElderlyContext';
import { database } from '@/database';
import type { DailyTask, Routine } from '@/database/models';
import { ensureTasksForDate } from '@/database/repositories/dailyTasks';
import { deleteExpiredRoutines } from '@/database/repositories/routines';
import { ROUTINE_COLUMNS } from './useRoutines';
import { idsFromScopeKey, useElderlyScopeKey } from './useElderlyIds';
import { useToday } from './useToday';

export type TodayTask = {
  task: DailyTask;
  /** Routine reached through `task.routine_id`; null if it was deleted. */
  routine: Routine | null;
  /** Routine title, or the copy stored on the task when the routine no longer exists. */
  title: string;
  description: string | null;
  scheduledTime: string | null;
};

export type TodayTasksState = {
  today: string;
  /** False when the user has no elderly person on this device. */
  hasElderly: boolean;
  tasks: TodayTask[];
  completedCount: number;
  isLoading: boolean;
  error: string | null;
};

const TASK_COLUMNS = ['status', 'title', 'routine_id', 'completed_at', 'notes', 'scheduled_date'];

type Loaded<T> = { key: string; records: T[] };

function byTime(a: TodayTask, b: TodayTask): number {
  if (a.scheduledTime === b.scheduledTime) {
    return a.title.localeCompare(b.title);
  }
  if (a.scheduledTime === null) {
    return 1;
  }
  if (b.scheduledTime === null) {
    return -1;
  }
  return a.scheduledTime.localeCompare(b.scheduledTime);
}

/**
 * Today's tasks of the signed-in user's elderly people, sorted by time, joined
 * with their routine. Generates the missing tasks on mount and every time the
 * app comes back to the foreground.
 *
 * `deleteExpiredRoutines`: also delete routines whose last day has passed,
 * right before generating. Only the family coordinator's screen enables it.
 */
export function useTodayTasks({
  deleteExpiredRoutines: shouldDeleteExpired = false,
  targetElderlyId,
}: { deleteExpiredRoutines?: boolean; targetElderlyId?: string | null } = {}): TodayTasksState {
  const scopeKey = useElderlyScopeKey();
  const activeElderly = useOptionalActiveElderly();
  const { today, openCount } = useToday();
  const [tasks, setTasks] = useState<Loaded<DailyTask> | null>(null);
  const [routines, setRoutines] = useState<Loaded<Routine> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const preferredId = targetElderlyId ?? activeElderly?.activeElderlyId ?? null;

  // Everything loaded for this scope and day; anything else is stale.
  const loadKey = scopeKey === null ? null : `${scopeKey}|${today}`;

  useEffect(() => {
    const scopeIds = idsFromScopeKey(scopeKey);
    if (scopeIds.length === 0) {
      return;
    }
    const orderedIds =
      preferredId && scopeIds.includes(preferredId)
        ? [preferredId, ...scopeIds.filter((id) => id !== preferredId)]
        : scopeIds;
    const removeExpired = shouldDeleteExpired
      ? deleteExpiredRoutines(orderedIds, today)
      : Promise.resolve(0);
    removeExpired
      .then(() => ensureTasksForDate(orderedIds, today))
      .then(
        () => setError(null),
        (generationError: unknown) => {
          console.warn('[tasks] Could not update today tasks', generationError);
          setError('No se pudieron generar las tareas de hoy.');
        },
      );
  }, [scopeKey, preferredId, today, openCount, shouldDeleteExpired]);

  useEffect(() => {
    const elderlyIds = idsFromScopeKey(scopeKey);
    if (loadKey === null || elderlyIds.length === 0) {
      return undefined;
    }
    const taskSubscription = database
      .get<DailyTask>('daily_tasks')
      .query(Q.where('elderly_id', Q.oneOf(elderlyIds)), Q.where('scheduled_date', today))
      .observeWithColumns(TASK_COLUMNS)
      .subscribe((records) => setTasks({ key: loadKey, records }));
    const routineSubscription = database
      .get<Routine>('routines')
      .query(Q.where('elderly_id', Q.oneOf(elderlyIds)))
      .observeWithColumns(ROUTINE_COLUMNS)
      .subscribe((records) => setRoutines({ key: loadKey, records }));
    return () => {
      taskSubscription.unsubscribe();
      routineSubscription.unsubscribe();
    };
  }, [scopeKey, today, loadKey]);

  const hasElderly = idsFromScopeKey(scopeKey).length > 0;
  const currentTasks = tasks?.key === loadKey ? tasks : null;
  const currentRoutines = routines?.key === loadKey ? routines : null;

  // Depends on the state objects (new on every emission), not on the record
  // arrays: Watermelon may re-emit the same array with updated records.
  const items = useMemo(() => {
    const routinesById = new Map(
      (currentRoutines?.records ?? []).map((routine) => [routine.id, routine]),
    );
    return (currentTasks?.records ?? [])
      .map((task): TodayTask => {
        const routine = task.routineId ? (routinesById.get(task.routineId) ?? null) : null;
        return {
          task,
          routine,
          title: routine?.title ?? task.title ?? 'Actividad',
          description: routine?.description ?? null,
          scheduledTime: routine?.scheduledTime ?? null,
        };
      })
      .sort(byTime);
  }, [currentTasks, currentRoutines]);

  return {
    today,
    hasElderly,
    tasks: hasElderly ? items : [],
    completedCount: hasElderly
      ? items.filter((item) => item.task.status === 'COMPLETED').length
      : 0,
    isLoading:
      scopeKey === null || (hasElderly && (currentTasks === null || currentRoutines === null)),
    error: hasElderly ? error : null,
  };
}
