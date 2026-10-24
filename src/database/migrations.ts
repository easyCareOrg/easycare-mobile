import {
  addColumns,
  schemaMigrations,
  unsafeExecuteSql,
} from '@nozbe/watermelondb/Schema/migrations';

/**
 * Schema migrations. Every `schema.ts` version bump needs a step here.
 * Never change a version that has already been released: add a new one.
 *
 * Note: the SQL backfills below write directly to SQLite, so they do not mark
 * records as changed for sync. The backend has to apply its own equivalent
 * migration (see docs/sync-pendientes-backend.md).
 */
export default schemaMigrations({
  migrations: [
    {
      // Routine recurrence and the task title copy.
      toVersion: 3,
      steps: [
        addColumns({
          table: 'routines',
          columns: [
            { name: 'specific_dates', type: 'string', isOptional: true },
            { name: 'week_days', type: 'string', isOptional: true },
            { name: 'month_day', type: 'number', isOptional: true },
            { name: 'is_end_of_month', type: 'boolean', isOptional: true },
            { name: 'start_date', type: 'string', isOptional: true },
            { name: 'end_date', type: 'string', isOptional: true },
          ],
        }),
        addColumns({
          table: 'daily_tasks',
          columns: [{ name: 'title', type: 'string', isOptional: true }],
        }),
        // Existing routines start on the day they were created and have no end.
        unsafeExecuteSql(
          "UPDATE routines SET start_date = date(created_at / 1000, 'unixepoch', 'localtime') " +
            "WHERE start_date IS NULL AND recurrence != 'CUSTOM';",
        ),
        // Existing tasks keep a copy of their routine title.
        unsafeExecuteSql(
          'UPDATE daily_tasks SET title = ' +
            '(SELECT routines.title FROM routines WHERE routines.id = daily_tasks.routine_id) ' +
            'WHERE title IS NULL;',
        ),
      ],
    },
    {
      // From main: medications per elderly person and structured dose.
      toVersion: 2,
      steps: [
        addColumns({
          table: 'medications',
          columns: [{ name: 'elderly_id', type: 'string', isIndexed: true }],
        }),
        addColumns({
          table: 'prescriptions',
          columns: [
            { name: 'dose_amount', type: 'number' },
            { name: 'dose_unit', type: 'string' },
            { name: 'intake_time', type: 'string' },
          ],
        }),
      ],
    },
  ],
});
