/**
 * TEMPORARY development helpers. Remove the whole `src/dev/` folder and the
 * `<DevToolsPanel />` line in `src/app/(app)/activities.tsx` when no longer needed.
 *
 * Records seeded here are written with `_status: 'synced'`, so the existing
 * sync never pushes them to the backend.
 */
import { Q } from '@nozbe/watermelondb';
import type { AuthUser } from '@/api/types';
import { database } from '@/database';
import { newUuid } from '@/database/ids';
import type { CaregiverAssignment, DailyTask, Elderly, Routine } from '@/database/models';

/** Fixed id of the seeded elderly person. Replace it with the real backend id if you have one. */
export const DEV_ELDERLY_ID = '0b6a9f1e-2d4c-4e8a-9b3f-5c7d1e2a4f60';

/**
 * Seeds the elderly person for the signed-in user:
 * - Coordinator: creates the elderly person with `family_coordinator_id` = user.
 * - Caregiver: creates an ACTIVE assignment to that elderly person (seed with the coordinator first).
 * Returns a message to show.
 */
export async function seedElderly(user: AuthUser): Promise<string> {
  return database.write(async () => {
    const elderlies = database.get<Elderly>('elderlies');
    const existing = await elderlies.query(Q.where('id', DEV_ELDERLY_ID)).fetch();
    const now = Date.now();

    if (user.role === 'FAMILY_COORDINATOR') {
      if (existing.length > 0) {
        return existing[0].familyCoordinatorId === user.userId
          ? 'La persona mayor ya estaba sembrada para este coordinador.'
          : 'La persona mayor de prueba ya existe y pertenece a otro coordinador.';
      }
      await database.batch(
        elderlies.prepareCreateFromDirtyRaw({
          id: DEV_ELDERLY_ID,
          family_coordinator_id: user.userId,
          first_name: 'Persona',
          last_name: 'Mayor (prueba)',
          birth_date: null,
          blood_type: null,
          allergies: null,
          created_at: now,
          updated_at: now,
          _status: 'synced',
          _changed: '',
        }),
      );
      return 'Persona mayor sembrada para este coordinador.';
    }

    if (existing.length === 0) {
      return 'Primero siembra la persona mayor iniciando sesión como coordinador.';
    }
    const assignments = database.get<CaregiverAssignment>('caregiver_assignments');
    const assigned = await assignments
      .query(Q.where('caregiver_id', user.userId), Q.where('elderly_id', DEV_ELDERLY_ID))
      .fetch();
    if (assigned.length > 0) {
      return 'Este cuidador ya tenía la asignación.';
    }
    await database.batch(
      assignments.prepareCreateFromDirtyRaw({
        id: newUuid(),
        elderly_id: DEV_ELDERLY_ID,
        caregiver_id: user.userId,
        status: 'ACTIVE',
        created_at: now,
        updated_at: now,
        _status: 'synced',
        _changed: '',
      }),
    );
    return 'Asignación ACTIVE creada para este cuidador.';
  });
}

/**
 * Permanently deletes ALL rows of `routines` and `daily_tasks` (including rows
 * already marked as deleted). Does not touch any other table.
 * Only for the one-off cleanup of test data after switching to UUID ids.
 */
export async function clearRoutinesAndTasks(): Promise<string> {
  return database.write(async () => {
    // Raw SQL so rows marked as deleted are included too.
    const tasks = await database
      .get<DailyTask>('daily_tasks')
      .query(Q.unsafeSqlQuery('SELECT * FROM daily_tasks'))
      .fetch();
    const routines = await database
      .get<Routine>('routines')
      .query(Q.unsafeSqlQuery('SELECT * FROM routines'))
      .fetch();
    await database.batch(
      ...tasks.map((task) => task.prepareDestroyPermanently()),
      ...routines.map((routine) => routine.prepareDestroyPermanently()),
    );
    return `Borradas ${routines.length} rutina(s) y ${tasks.length} tarea(s).`;
  });
}
