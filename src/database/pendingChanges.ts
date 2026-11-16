import { Q, type Database } from '@nozbe/watermelondb';
import { hasUnsyncedChanges } from '@nozbe/watermelondb/sync';

/** Device-only tables must never block logout or inflate the sync badge. */
const DEVICE_ONLY_TABLES = new Set(['alert_read_states']);

/** Returns true if any WatermelonDB table has created, updated or deleted records pending sync. */
export async function hasPendingChanges(database: Database): Promise<boolean> {
  if (!(await hasUnsyncedChanges({ database }))) {
    return false;
  }
  return (await countPendingChanges(database)) > 0;
}

/** Deleted records are hidden from queries, but still need to be sent to the server. */
export async function countPendingChanges(database: Database): Promise<number> {
  return database.read(async () => {
    const counts = await Promise.all(
      Object.values(database.collections.map).map(async (collection) => {
        if (DEVICE_ONLY_TABLES.has(collection.table)) {
          return 0;
        }
        const [changed, deleted] = await Promise.all([
          collection.query(Q.where('_status', Q.oneOf(['created', 'updated']))).fetchCount(),
          database.adapter.getDeletedRecords(collection.table),
        ]);
        return changed + deleted.length;
      }),
    );
    return counts.reduce((total, count) => total + count, 0);
  });
}
