import { useEffect, useMemo, useState } from 'react';
import { Q } from '@nozbe/watermelondb';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/auth/AuthContext';
import { database } from '@/database';
import type { DailyTask, Routine } from '@/database/models';
import { buildAgendaTasksForDate, type AgendaTaskItem } from '@/domain/elderlyAgenda';
import { ROUTINE_COLUMNS } from './useRoutines';

const TASK_COLUMNS = ['status', 'title', 'routine_id', 'scheduled_date'];

type Loaded<T> = { key: string; records: T[] };
type KeyedError = { key: string };

export type AgendaTasksState = {
  date: string;
  tasks: AgendaTaskItem[];
  isLoading: boolean;
  error: string | null;
  hasElderly: boolean;
  retry: () => void;
};

/**
 * Read-only tasks for an explicit elderly id + date. Never falls back to another ficha.
 */
export function useAgendaTasks(
  date: string,
  elderlyId: string | null | undefined,
): AgendaTasksState {
  const { user } = useAuth();
  const userId = user?.userId ?? null;
  const { t } = useTranslation('activities');
  const [tasks, setTasks] = useState<Loaded<DailyTask> | null>(null);
  const [routines, setRoutines] = useState<Loaded<Routine> | null>(null);
  const [error, setError] = useState<KeyedError | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const resolvedElderlyId = elderlyId ?? null;
  const loadKey =
    !userId || !resolvedElderlyId || !date
      ? null
      : `${userId}|${resolvedElderlyId}|${date}|agenda|${retryToken}`;

  useEffect(() => {
    if (loadKey === null || resolvedElderlyId === null) {
      return undefined;
    }
    const onError = () => setError({ key: loadKey });
    const taskSubscription = database
      .get<DailyTask>('daily_tasks')
      .query(Q.where('elderly_id', resolvedElderlyId), Q.where('scheduled_date', date))
      .observeWithColumns(TASK_COLUMNS)
      .subscribe((records) => setTasks({ key: loadKey, records }), onError);
    const routineSubscription = database
      .get<Routine>('routines')
      .query(Q.where('elderly_id', resolvedElderlyId))
      .observeWithColumns(ROUTINE_COLUMNS)
      .subscribe((records) => setRoutines({ key: loadKey, records }), onError);
    return () => {
      taskSubscription.unsubscribe();
      routineSubscription.unsubscribe();
    };
  }, [loadKey, resolvedElderlyId, date]);

  const currentTasks = loadKey !== null && tasks?.key === loadKey ? tasks : null;
  const currentRoutines = loadKey !== null && routines?.key === loadKey ? routines : null;
  const currentError =
    loadKey !== null && error?.key === loadKey ? t('errors.loadTasksFailed') : null;
  const hasElderly = resolvedElderlyId !== null;

  const items = useMemo(() => {
    if (!hasElderly || !date) {
      return [];
    }
    return buildAgendaTasksForDate(
      date,
      (currentRoutines?.records ?? []).map((routine) => ({
        id: routine.id,
        title: routine.title,
        description: routine.description,
        scheduledTime: routine.scheduledTime,
        rule: routine.rule,
      })),
      (currentTasks?.records ?? []).map((task) => ({
        id: task.id,
        routineId: task.routineId,
        title: task.title,
        status: task.status,
        scheduledDate: task.scheduledDate,
      })),
    );
  }, [currentTasks, currentRoutines, date, hasElderly]);

  return {
    date,
    tasks: hasElderly ? items : [],
    isLoading: Boolean(userId) && hasElderly && (currentTasks === null || currentRoutines === null),
    error: hasElderly ? currentError : null,
    hasElderly,
    retry: () => setRetryToken((value) => value + 1),
  };
}
