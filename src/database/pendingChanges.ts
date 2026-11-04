import { Q, type Database } from '@nozbe/watermelondb';
import { hasUnsyncedChanges } from '@nozbe/watermelondb/sync';

/** Returns true if any WatermelonDB table has created, updated or deleted records pending sync. */
export async function hasPendingChanges(database: Database): Promise<boolean> {
  return hasUnsyncedChanges({ database });
}

/** Deleted records are hidden from queries, but still need to be sent to the server. */
export async function countPendingChanges(database: Database): Promise<number> {
  return database.read(async () => {
    const counts = await Promise.all(
      Object.values(database.collections.map).map(async (collection) => {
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
