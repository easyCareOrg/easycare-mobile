import { addDays, occursOn, type RecurrenceRule, type TaskStatus } from '@/domain/recurrence';
import { t } from '@/i18n/core';
import { getDateBcp47Tag } from '@/i18n/dateLocale';

export type ActivityDayRelation = 'past' | 'today' | 'future';

export type ActivityRoutineSource = {
  id: string;
  title: string;
  description: string | null;
  scheduledTime: string | null;
  isCritical: boolean;
  rule: RecurrenceRule;
};

export type ActivityTaskSource = {
  id: string;
  routineId: string | null;
  title: string | null;
  scheduledDate: string;
  status: TaskStatus;
  completedAt: Date | null;
  notes: string | null;
};

export type ActivityDayItem<
  TTask extends ActivityTaskSource = ActivityTaskSource,
  TRoutine extends ActivityRoutineSource = ActivityRoutineSource,
> = {
  key: string;
  /** Real DailyTask record when persisted in DB; null for future virtual projections. */
  task: TTask | null;
  /** Associated routine when linked and not deleted; null for standalone tasks or deleted routines. */
  routine: TRoutine | null;
  title: string;
  description: string | null;
  scheduledTime: string | null;
  isCritical: boolean;
  status: TaskStatus;
  completedAt: Date | null;
  notes: string | null;
  /** True when projected from a routine rule on a future date without a persisted DailyTask yet. */
  isVirtual: boolean;
  /** True when this task is a one-off DailyTask without a linked routine. */
  isStandalone: boolean;
};

export type ActivitiesDaySummary<
  TTask extends ActivityTaskSource = ActivityTaskSource,
  TRoutine extends ActivityRoutineSource = ActivityRoutineSource,
> = {
  relation: ActivityDayRelation;
  items: ActivityDayItem<TTask, TRoutine>[];
  completedCount: number;
  totalCount: number;
  percent: number;
};

function parseLocalDate(isoDate: string): Date {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

function capitalize(value: string): string {
  return value.charAt(0).toLocaleUpperCase(getDateBcp47Tag()) + value.slice(1);
}

function formatDateParts(date: Date, weekday: 'long' | 'short', month: 'long' | 'short'): string {
  const locale = getDateBcp47Tag();
  const weekdayLabel = new Intl.DateTimeFormat(locale, { weekday }).format(date);
  const dayMonth = new Intl.DateTimeFormat(locale, { day: 'numeric', month }).format(date);
  return `${capitalize(weekdayLabel)} ${dayMonth}`;
}

/** Compares `selectedDate` against `today` ("yyyy-MM-dd"). */
export function getActivityDayRelation(selectedDate: string, today: string): ActivityDayRelation {
  if (selectedDate < today) {
    return 'past';
  }
  if (selectedDate > today) {
    return 'future';
  }
  return 'today';
}

/**
 * Formats the subtitle below "Objetivos diarios" matching Figma:
 * e.g. "Miércoles 11 de noviembre".
 */
export function formatActivityHeaderDate(isoDate: string): string {
  return formatDateParts(parseLocalDate(isoDate), 'long', 'long');
}

/**
 * Formats the compact centered label inside the `< Hoy >` date pill selector.
 */
export function formatActivityPillLabel(selectedDate: string, today: string): string {
  if (selectedDate === today) {
    return t('activities:dates.today');
  }
  if (selectedDate === addDays(today, -1)) {
    return t('activities:dates.yesterday');
  }
  if (selectedDate === addDays(today, 1)) {
    return t('activities:dates.tomorrow');
  }
  return formatDateParts(parseLocalDate(selectedDate), 'short', 'short');
}

function compareActivities<
  TTask extends ActivityTaskSource,
  TRoutine extends ActivityRoutineSource,
>(a: ActivityDayItem<TTask, TRoutine>, b: ActivityDayItem<TTask, TRoutine>): number {
  const aPending = a.status === 'PENDING' ? 0 : 1;
  const bPending = b.status === 'PENDING' ? 0 : 1;
  if (aPending !== bPending) {
    return aPending - bPending;
  }

  const timeA = a.scheduledTime;
  const timeB = b.scheduledTime;
  if (timeA !== null && timeB !== null && timeA !== timeB) {
    return timeA.localeCompare(timeB);
  }
  if (timeA !== null && timeB === null) {
    return -1;
  }
  if (timeA === null && timeB !== null) {
    return 1;
  }

  return a.title.localeCompare(b.title, getDateBcp47Tag());
}

/**
 * Builds the activity list and completion stats for any selected date:
 * - `today` & `past`: persisted `daily_tasks` joined with routines.
 * - `future`: persisted `daily_tasks` (e.g. standalone tasks) + virtual routine occurrences.
 *
 * Ordering matches Figma (`actividades CUIDADOR` / `Homepage`): pending first, then resolved,
 * each group ordered by scheduled time (untimed last) and title.
 */
export function buildActivitiesForDate<
  TTask extends ActivityTaskSource,
  TRoutine extends ActivityRoutineSource,
>(
  selectedDate: string,
  today: string,
  routines: readonly TRoutine[],
  tasks: readonly TTask[],
  fallbackTitle: string = t('activities:fallbackTitle'),
): ActivitiesDaySummary<TTask, TRoutine> {
  const relation = getActivityDayRelation(selectedDate, today);
  const dayTasks = tasks.filter((task) => task.scheduledDate === selectedDate);
  const routineById = new Map(routines.map((routine) => [routine.id, routine]));
  const coveredRoutineIds = new Set(
    dayTasks.map((task) => task.routineId).filter((id): id is string => Boolean(id)),
  );

  const persistedItems: ActivityDayItem<TTask, TRoutine>[] = dayTasks.map((task) => {
    const routine = task.routineId ? (routineById.get(task.routineId) ?? null) : null;
    return {
      key: `task:${task.id}`,
      task,
      routine,
      title: routine?.title ?? task.title ?? fallbackTitle,
      description: routine?.description ?? null,
      scheduledTime: routine?.scheduledTime ?? null,
      isCritical: Boolean(routine?.isCritical),
      status: task.status,
      completedAt: task.completedAt,
      notes: task.notes,
      isVirtual: false,
      isStandalone: task.routineId === null,
    };
  });

  const projectedItems: ActivityDayItem<TTask, TRoutine>[] =
    relation === 'future'
      ? routines
          .filter(
            (routine) => occursOn(routine.rule, selectedDate) && !coveredRoutineIds.has(routine.id),
          )
          .map((routine) => ({
            key: `routine:${routine.id}:${selectedDate}`,
            task: null,
            routine,
            title: routine.title,
            description: routine.description,
            scheduledTime: routine.scheduledTime,
            isCritical: Boolean(routine.isCritical),
            status: 'PENDING' as const,
            completedAt: null,
            notes: null,
            isVirtual: true,
            isStandalone: false,
          }))
      : [];

  const items = [...persistedItems, ...projectedItems].sort(compareActivities);
  const completedCount = items.filter((item) => item.status === 'COMPLETED').length;
  const totalCount = items.length;
  const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return {
    relation,
    items,
    completedCount,
    totalCount,
    percent,
  };
}

export function validateStandaloneTaskTitle(title: string): string | null {
  const trimmed = title.trim();
  if (trimmed.length === 0) {
    return t('activities:errors.taskNameRequired');
  }
  if (trimmed.length > 120) {
    return t('activities:errors.taskNameTooLong');
  }
  return null;
}
