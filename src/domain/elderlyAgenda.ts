import { occursOn, type TaskStatus } from '@/domain/recurrence';
import { t } from '@/i18n/core';

export type AgendaTaskStatus = TaskStatus;

/** Getters so each read follows the active language. */
export const AGENDA_TASK_STATUS_LABELS: Readonly<Record<AgendaTaskStatus, string>> = {
  get PENDING() {
    return t('elderly:agenda.taskStatus.PENDING');
  },
  get COMPLETED() {
    return t('elderly:agenda.taskStatus.COMPLETED');
  },
  get SKIPPED() {
    return t('elderly:agenda.taskStatus.SKIPPED');
  },
};

export type AgendaTaskSource = {
  id: string;
  routineId: string | null;
  title: string | null;
  status: TaskStatus;
  scheduledDate: string;
};

export type AgendaRoutineSource = {
  id: string;
  title: string;
  description: string | null;
  scheduledTime: string | null;
  rule: Parameters<typeof occursOn>[0];
};

export type AgendaTaskItem = {
  key: string;
  title: string;
  description: string | null;
  scheduledTime: string | null;
  status: AgendaTaskStatus;
};

/**
 * Read-only day projection: daily_tasks win over routine occurrences; standalone tasks included.
 * Does not create or update task rows.
 */
export function buildAgendaTasksForDate(
  date: string,
  routines: readonly AgendaRoutineSource[],
  tasks: readonly AgendaTaskSource[],
): AgendaTaskItem[] {
  const dayTasks = tasks.filter((task) => task.scheduledDate === date);
  const coveredRoutineIds = new Set(
    dayTasks.map((task) => task.routineId).filter((id): id is string => Boolean(id)),
  );
  const routineById = new Map(routines.map((routine) => [routine.id, routine]));

  const fromRecords: AgendaTaskItem[] = dayTasks.map((task) => {
    const routine = task.routineId ? (routineById.get(task.routineId) ?? null) : null;
    return {
      key: `task:${task.id}`,
      title: routine?.title ?? task.title ?? t('elderly:agenda.taskFallbackTitle'),
      description: routine?.description ?? null,
      scheduledTime: routine?.scheduledTime ?? null,
      status: task.status,
    };
  });

  const fromRoutines: AgendaTaskItem[] = routines
    .filter((routine) => occursOn(routine.rule, date) && !coveredRoutineIds.has(routine.id))
    .map((routine) => ({
      key: `routine:${routine.id}:${date}`,
      title: routine.title,
      description: routine.description,
      scheduledTime: routine.scheduledTime,
      status: 'PENDING' as const,
    }));

  return [...fromRecords, ...fromRoutines].sort((a, b) => {
    const timeA = a.scheduledTime;
    const timeB = b.scheduledTime;
    if (timeA != null && timeB != null && timeA !== timeB) {
      return timeA.localeCompare(timeB);
    }
    if (timeA != null && timeB == null) {
      return -1;
    }
    if (timeA == null && timeB != null) {
      return 1;
    }
    // Untimed: recorded daily_tasks before virtual routine occurrences, then title.
    const rank = (item: AgendaTaskItem) => (item.key.startsWith('task:') ? 0 : 1);
    const bySource = rank(a) - rank(b);
    if (bySource !== 0) {
      return bySource;
    }
    return a.title.localeCompare(b.title);
  });
}
