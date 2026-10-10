import { addColumns, schemaMigrations } from '@nozbe/watermelondb/Schema/migrations';

export default schemaMigrations({
  migrations: [
    {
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
