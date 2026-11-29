import { writeLocal } from '../localWrites';
import { Q } from '@nozbe/watermelondb';
import { isIsoDate, occursOn, todayIso } from '@/domain/recurrence';
import { t } from '@/i18n/core';
import { database } from '../index';
import { dailyTaskId, newUuid } from '../ids';
import type { DailyTask, Routine } from '../models';

// Watermelon requires prepared changes (`prepare*`) to be passed to `batch()`
// synchronously, so the helpers below separate reads (async) from preparing (sync).

/**
 * Routines among `routines` that have no task on `date` yet.
 *
 * A task counts as existing when there is a row with its deterministic id or
 * with the same routine_id + scheduled_date (e.g. one pulled from the backend).
 * The check uses raw SQL so it also sees tasks marked as deleted: a task that
 * was retired is never created again, and its id is never reused.
 */
export async function findRoutinesWithoutTask(
  routines: Routine[],
  date: string,
): Promise<Routine[]> {
  if (routines.length === 0) {
    return [];
  }

  const routineIds = routines.map((routine) => routine.id);
  const taskIds = routineIds.map((routineId) => dailyTaskId(routineId, date));
  const placeholders = routineIds.map(() => '?').join(', ');

  const existing: { id: string; routine_id: string | null }[] = await database
    .get<DailyTask>('daily_tasks')
    .query(
      Q.unsafeSqlQuery(
        `SELECT id, routine_id FROM daily_tasks WHERE scheduled_date = ? ` +
          `AND (routine_id IN (${placeholders}) OR id IN (${placeholders}))`,
        [date, ...routineIds, ...taskIds],
      ),
    )
    .unsafeFetchRaw();

  const existingIds = new Set(existing.map((row) => row.id));
  const coveredRoutines = new Set(existing.map((row) => row.routine_id));
  return routines.filter(
    (routine, index) => !existingIds.has(taskIds[index]) && !coveredRoutines.has(routine.id),
  );
}

/** Prepares (does not save) the PENDING task of `routine` on `date`, with its deterministic id. */
export function prepareTask(
  routine: Pick<Routine, 'id' | 'elderlyId'>,
  title: string,
  date: string,
): DailyTask {
  return database.get<DailyTask>('daily_tasks').prepareCreate((task) => {
    task._raw.id = dailyTaskId(routine.id, date);
    task.elderlyId = routine.elderlyId;
    task.routineId = routine.id;
    task.caregiverId = null;
    task.title = title;
    task.scheduledDate = date;
    task.status = 'PENDING';
    task.completedAt = null;
    task.notes = null;
  });
}

/** PENDING tasks of `routineId` scheduled after `today` (never past, today's or completed ones). */
export async function fetchFuturePendingTasks(
  routineId: string,
  today: string,
): Promise<DailyTask[]> {
  const pending = await database
    .get<DailyTask>('daily_tasks')
    .query(Q.where('routine_id', routineId), Q.where('status', 'PENDING'))
    .fetch();
  return pending.filter((task) => task.scheduledDate > today);
}

/**
 * Creates the missing tasks for `date` from the routines of `elderlyIds`.
 * Idempotent: running it again (or on another device) creates nothing new.
 * Returns how many tasks were created.
 */
export async function ensureTasksForDate(elderlyIds: string[], date: string): Promise<number> {
  if (elderlyIds.length === 0) {
    return 0;
  }

  return writeLocal(async () => {
    const routines = await database
      .get<Routine>('routines')
      .query(Q.where('elderly_id', Q.oneOf(elderlyIds)))
      .fetch();
    const due = routines.filter((routine) => occursOn(routine.rule, date));
    const missing = await findRoutinesWithoutTask(due, date);
    if (missing.length > 0) {
      await database.batch(missing.map((routine) => prepareTask(routine, routine.title, date)));
    }
    return missing.length;
  });
}

/** La tarea ya no está pendiente: el primer registro se conserva. */
export class TaskAlreadyResolvedError extends Error {
  constructor() {
    super(t('activities:errors.taskAlreadyResolved'));
    this.name = 'TaskAlreadyResolvedError';
  }
}

export type TaskOutcome = {
  outcome: 'COMPLETED' | 'SKIPPED';
  caregiverId: string;
  /** Observaciones al completar o motivo al omitir. */
  note: string;
};

/**
 * Marca una tarea PENDING como completada u omitida, en local (la sincronización la sube
 * después). Es inmutable: si ya no está pendiente se lanza `TaskAlreadyResolvedError`.
 * La hora de registro es la del momento en que el cuidador confirma.
 */
export async function resolveTask(task: DailyTask, input: TaskOutcome): Promise<void> {
  const note = input.note.trim();
  if (input.outcome === 'SKIPPED' && note.length === 0) {
    throw new Error(t('activities:errors.skipReasonRequired'));
  }

  await writeLocal(async () => {
    // Recarga la tarea dentro de la escritura: puede haber cambiado por una sincronización.
    const current = await database.get<DailyTask>('daily_tasks').find(task.id);
    if (current.status !== 'PENDING') {
      throw new TaskAlreadyResolvedError();
    }
    await current.update((record) => {
      record.status = input.outcome;
      record.completedAt = new Date();
      record.caregiverId = input.caregiverId;
      record.notes = note.length > 0 ? note : null;
    });
  });
}

export type StandaloneTaskInput = {
  title: string;
  /** "yyyy-MM-dd" */
  scheduledDate: string;
  notes?: string | null;
};

/**
 * Crea una tarea puntual (sin rutina recurrente, `routine_id = null`) para un día concreto.
 * Permitido tanto a coordinadores como a cuidadores según `SyncPushGuard`.
 */
export async function createStandaloneTask(
  elderlyId: string,
  input: StandaloneTaskInput,
  today: string = todayIso(),
): Promise<DailyTask> {
  const title = input.title.trim();
  if (title.length === 0) {
    throw new Error(t('activities:errors.taskNameRequired'));
  }
  if (!isIsoDate(input.scheduledDate)) {
    throw new Error(t('activities:errors.taskDateInvalid'));
  }
  if (input.scheduledDate < today) {
    throw new Error(t('activities:errors.taskDateInPast'));
  }
  const notes = input.notes?.trim() ?? '';
  const id = newUuid();

  return writeLocal(async () =>
    database.get<DailyTask>('daily_tasks').create((record) => {
      record._raw.id = id;
      record.elderlyId = elderlyId;
      record.routineId = null;
      record.caregiverId = null;
      record.title = title;
      record.scheduledDate = input.scheduledDate;
      record.status = 'PENDING';
      record.completedAt = null;
      record.notes = notes.length > 0 ? notes : null;
    }),
  );
}
