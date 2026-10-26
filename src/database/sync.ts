import { Q } from '@nozbe/watermelondb';
import { synchronize } from '@nozbe/watermelondb/sync';
import { pullSync, pushSync, type SyncChanges } from '@/api/endpoints/sync';
import { database } from './index';

const SQL_CHUNK_SIZE = 500;

/**
 * El pull va antes que el push, así que un registro que acabamos de borrar en local (y aún no
 * hemos subido) vuelve del servidor como "created". Watermelon lo recrearía y la baja se perdería;
 * se descarta para que el push posterior la aplique en el servidor.
 */
async function dropCreatedPendingDelete(changes: SyncChanges): Promise<SyncChanges> {
  const result: SyncChanges = {};

  for (const [table, tableChanges] of Object.entries(changes)) {
    const created = tableChanges.created ?? [];
    if (created.length === 0) {
      result[table] = tableChanges;
      continue;
    }

    const ids = created.map((record) => String(record.id));
    const deletedLocally = new Set<string>();
    for (let start = 0; start < ids.length; start += SQL_CHUNK_SIZE) {
      const chunk = ids.slice(start, start + SQL_CHUNK_SIZE);
      const rows: { id: string }[] = await database
        .get(table)
        .query(
          Q.unsafeSqlQuery(
            `SELECT id FROM ${table} WHERE _status = 'deleted' AND id IN (${chunk.map(() => '?').join(', ')})`,
            chunk,
          ),
        )
        .unsafeFetchRaw();
      rows.forEach((row) => deletedLocally.add(row.id));
    }

    result[table] = {
      ...tableChanges,
      created: created.filter((record) => !deletedLocally.has(String(record.id))),
    };
  }

  return result;
}

let syncInFlight: Promise<void> | null = null;

/**
 * Runs WatermelonDB synchronize() against the Spring pull/push endpoints.
 * Concurrent calls are coalesced into a single in-flight sync.
 */
export async function syncDatabase(): Promise<void> {
  if (syncInFlight) {
    return syncInFlight;
  }

  syncInFlight = (async () => {
    await synchronize({
      database,
      pullChanges: async ({ lastPulledAt }) => {
        const response = await pullSync(lastPulledAt ?? null);
        return {
          changes: await dropCreatedPendingDelete(response.changes),
          timestamp: response.timestamp,
        };
      },
      pushChanges: async ({ changes, lastPulledAt }) => {
        await pushSync(changes as Parameters<typeof pushSync>[0], lastPulledAt ?? null);
      },
    });
  })().finally(() => {
    syncInFlight = null;
  });

  return syncInFlight;
}
