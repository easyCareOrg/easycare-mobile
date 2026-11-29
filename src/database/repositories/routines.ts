import { writeLocal } from '../localWrites';
import { Q } from '@nozbe/watermelondb';
import { recurrenceErrorMessage } from '@/constants/routines';
import {
  isExpired,
  normalizeRule,
  occursOn,
  ruleToColumns,
  todayIso,
  validateNotPast,
  validateRule,
  type RecurrenceRule,
  type RoutineRecurrence,
} from '@/domain/recurrence';
import { t } from '@/i18n/core';
import { database } from '../index';
import { newUuid } from '../ids';
import type { Routine } from '../models';
import { fetchFuturePendingTasks, findRoutinesWithoutTask, prepareTask } from './dailyTasks';

// Reads happen first; then every change is prepared and passed to `batch()`
// synchronously, as Watermelon requires.

/** Fields edited in the routine form. */
export type RoutineInput = {
  title: string;
  description: string;
  /** "HH:mm" */
  scheduledTime: string;
  isCritical: boolean;
  rule: RecurrenceRule;
};

/**
 * Same checks as the form. `original` is the routine's rule before editing
 * (null when creating): only new or changed dates must not be in the past.
 */
function assertValid(input: RoutineInput, original: RecurrenceRule | null, today: string): void {
  if (input.title.trim().length === 0) {
    throw new Error(t('activities:errors.activityNameRequired'));
  }
  if (input.description.trim().length === 0) {
    throw new Error(t('activities:errors.descriptionRequired'));
  }
  const ruleError =
    validateRule(input.rule) ?? validateNotPast(normalizeRule(input.rule), original, today);
  if (ruleError) {
    throw new Error(recurrenceErrorMessage(ruleError));
  }
}

/** Copies the input to the record; recurrence fields that do not apply are set to null. */
function applyInput(routine: Routine, input: RoutineInput): void {
  const columns = ruleToColumns(input.rule);
  routine.title = input.title.trim();
  routine.description = input.description.trim() || null;
  routine.scheduledTime = input.scheduledTime;
  routine.isCritical = input.isCritical;
  routine.recurrence = columns.recurrence as RoutineRecurrence;
  routine.specificDates = columns.specificDates;
  routine.weekDays = columns.weekDays;
  routine.monthDay = columns.monthDay;
  routine.isEndOfMonth = columns.isEndOfMonth;
  routine.startDate = columns.startDate;
  routine.endDate = columns.endDate;
}

/** Creates the routine and, if it applies today, today's task. */
export async function createRoutine(
  elderlyId: string,
  input: RoutineInput,
  today: string = todayIso(),
): Promise<Routine> {
  assertValid(input, null, today);
  const id = newUuid();
  const title = input.title.trim();

  return writeLocal(async () => {
    const routine = database.get<Routine>('routines').prepareCreate((record) => {
      record._raw.id = id;
      record.elderlyId = elderlyId;
      applyInput(record, input);
    });
    const tasks = occursOn(normalizeRule(input.rule), today)
      ? [prepareTask({ id, elderlyId }, title, today)]
      : [];
    await database.batch(routine, ...tasks);
    return routine;
  });
}

/**
 * Updates the routine and recalculates only the future: pending tasks after
 * today that no longer match are retired. Past, today's and completed tasks
 * are left as they are.
 */
export async function updateRoutine(
  routine: Routine,
  input: RoutineInput,
  today: string = todayIso(),
): Promise<void> {
  assertValid(input, routine.rule, today);
  const rule = normalizeRule(input.rule);
  const title = input.title.trim();

  await writeLocal(async () => {
    const future = await fetchFuturePendingTasks(routine.id, today);
    const needsToday =
      occursOn(rule, today) && (await findRoutinesWithoutTask([routine], today)).length > 0;

    await database.batch(
      routine.prepareUpdate((record) => applyInput(record, input)),
      ...future
        .filter((task) => !occursOn(rule, task.scheduledDate))
        .map((task) => task.prepareMarkAsDeleted()),
      ...(needsToday ? [prepareTask(routine, title, today)] : []),
    );
  });
}

/**
 * Soft delete (`markAsDeleted`), so the deletion is recorded for sync. Only
 * pending tasks after today are retired; the history is kept.
 */
export async function deleteRoutine(routine: Routine, today: string = todayIso()): Promise<void> {
  await writeLocal(async () => {
    const future = await fetchFuturePendingTasks(routine.id, today);
    await database.batch(
      ...future.map((task) => task.prepareMarkAsDeleted()),
      routine.prepareMarkAsDeleted(),
    );
  });
}

/**
 * Deletes (same soft delete as `deleteRoutine`) the routines of `elderlyIds`
 * whose last day has fully passed: the end date, or the latest date of a CUSTOM
 * routine. On its last day a routine still applies. Routines without an end are
 * never deleted. Only the family coordinator's device should run this; the
 * deletion reaches caregivers through sync. Returns how many were deleted.
 */
export async function deleteExpiredRoutines(
  elderlyIds: string[],
  today: string = todayIso(),
): Promise<number> {
  if (elderlyIds.length === 0) {
    return 0;
  }

  return writeLocal(async () => {
    const routines = await database
      .get<Routine>('routines')
      .query(Q.where('elderly_id', Q.oneOf(elderlyIds)))
      .fetch();
    const expired = routines.filter((routine) => isExpired(routine.rule, today));
    if (expired.length === 0) {
      return 0;
    }

    const futureTasks = (
      await Promise.all(expired.map((routine) => fetchFuturePendingTasks(routine.id, today)))
    ).flat();
    await database.batch(
      ...futureTasks.map((task) => task.prepareMarkAsDeleted()),
      ...expired.map((routine) => routine.prepareMarkAsDeleted()),
    );
    return expired.length;
  });
}
