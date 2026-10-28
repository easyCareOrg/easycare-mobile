import { synchronize } from '@nozbe/watermelondb/sync';
import { pullSync, pushSync, type SyncChanges } from '@/api/endpoints/sync';
import { isApiError } from '@/api/errors';
import { database } from './index';

/**
 * El pull va antes que el push, así que un registro que acabamos de borrar en local (y aún no
 * hemos subido) vuelve del servidor como "created". Watermelon lo recrearía y la baja se perdería;
 * se descarta para que el push posterior la aplique en el servidor.
 */
async function dropCreatedPendingDelete(changes: SyncChanges): Promise<SyncChanges> {
  const result: SyncChanges = {};

  for (const [table, tableChanges] of Object.entries(changes)) {
    if (!Object.hasOwn(database.schema.tables, table))
      throw new Error('Tabla de sincronización no válida.');
    const created = tableChanges.created ?? [];
    if (created.length === 0) {
      result[table] = tableChanges;
      continue;
    }

    const deletedLocally = new Set(await database.adapter.getDeletedRecords(table));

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
export async function syncDatabase(signal?: AbortSignal): Promise<void> {
  if (syncInFlight) {
    return syncInFlight;
  }

  syncInFlight = (async () => {
    const remoteDeletes = new Map<string, Set<string>>();
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        await synchronize({
          database,
          sendCreatedAsUpdated: true,
          pullChanges: async ({ lastPulledAt }) => {
            if (signal?.aborted) throw new Error('Sincronización cancelada.');
            const response = await pullSync(lastPulledAt ?? null, signal);
            // A deleted server row may predate our cursor. A 409 supplies its authorized tombstone.
            for (const [table, ids] of remoteDeletes) {
              const changes = response.changes[table] ?? { created: [], updated: [], deleted: [] };
              response.changes[table] = {
                created: changes.created.filter((record) => !ids.has(String(record.id))),
                updated: changes.updated.filter((record) => !ids.has(String(record.id))),
                deleted: [...new Set([...changes.deleted, ...ids])],
              };
            }
            const guarded = await dropCreatedPendingDelete(response.changes);
            // Server timestamps can echo our acknowledged creations on the next pull.
            // WatermelonDB's upsert mode accepts that echo without duplicate-create errors.
            const upserts = Object.fromEntries(
              Object.entries(guarded).map(([table, changes]) => [
                table,
                {
                  created: [],
                  updated: [...changes.created, ...changes.updated],
                  deleted: changes.deleted,
                },
              ]),
            );
            return {
              changes: upserts,
              timestamp: response.timestamp,
            };
          },
          pushChanges: async ({ changes, lastPulledAt }) => {
            await pushSync(changes as Parameters<typeof pushSync>[0], lastPulledAt ?? null, signal);
          },
        });
        return;
      } catch (error) {
        const details = isApiError(error)
          ? (error.details as { conflicts?: unknown } | undefined)
          : undefined;
        if (
          attempt !== 0 ||
          !isApiError(error) ||
          error.status !== 409 ||
          !Array.isArray(details?.conflicts) ||
          signal?.aborted
        )
          throw error;
        for (const conflict of details.conflicts) {
          if (typeof conflict !== 'object' || conflict === null) continue;
          const { table, id, deleted } = conflict as {
            table?: unknown;
            id?: unknown;
            deleted?: unknown;
          };
          if (
            deleted === true &&
            typeof table === 'string' &&
            Object.hasOwn(database.schema.tables, table) &&
            typeof id === 'string'
          ) {
            const ids = remoteDeletes.get(table) ?? new Set<string>();
            ids.add(id);
            remoteDeletes.set(table, ids);
          }
        }
      }
    }
  })().finally(() => {
    syncInFlight = null;
  });

  return syncInFlight;
}
