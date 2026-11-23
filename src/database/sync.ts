import { Q } from '@nozbe/watermelondb';
import { synchronize } from '@nozbe/watermelondb/sync';
import { pullSync, pushSync, type SyncChanges } from '@/api/endpoints/sync';
import { isApiError } from '@/api/errors';
import { database } from './index';

const SQL_CHUNK_SIZE = 500;
const LOCAL_ONLY_HANDOVER_FIELD = 'local_audio_path';
const LOCAL_ONLY_FAMILY_CHAT_FIELD = 'local_media_path';
/** Never pushed: device-only or server-authored tables. */
const PUSH_EXCLUDED_TABLES = new Set(['alert_read_states', 'care_alerts']);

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

/** Device-only field: never send local file paths to the server. */
function stripLocalOnlyField(changes: SyncChanges, table: string, field: string): SyncChanges {
  const tableChanges = changes[table];
  if (!tableChanges) {
    return changes;
  }

  const strip = (records: Record<string, unknown>[] | undefined) =>
    (records ?? []).map((record) => {
      const next = { ...record };
      delete next[field];
      return next;
    });

  return {
    ...changes,
    [table]: {
      ...tableChanges,
      created: strip(tableChanges.created as Record<string, unknown>[] | undefined),
      updated: strip(tableChanges.updated as Record<string, unknown>[] | undefined),
      deleted: tableChanges.deleted,
    },
  };
}

function stripLocalOnlyDeviceFields(changes: SyncChanges): SyncChanges {
  return stripLocalOnlyField(
    stripLocalOnlyField(changes, 'handover_audios', LOCAL_ONLY_HANDOVER_FIELD),
    'family_messages',
    LOCAL_ONLY_FAMILY_CHAT_FIELD,
  );
}

function stripPushExcludedTables(changes: SyncChanges): SyncChanges {
  const next: SyncChanges = { ...changes };
  for (const table of PUSH_EXCLUDED_TABLES) {
    delete next[table];
  }
  return next;
}

/**
 * Pull payloads omit device-only local paths. Re-inject them so Watermelon updates
 * do not wipe offline cache files.
 */
async function preserveLocalDevicePaths(
  changes: SyncChanges,
  table: string,
  field: string,
): Promise<SyncChanges> {
  const tableChanges = changes[table];
  if (!tableChanges) {
    return changes;
  }

  const updated = (tableChanges.updated ?? []) as Record<string, unknown>[];
  const created = (tableChanges.created ?? []) as Record<string, unknown>[];
  const ids = [...updated, ...created].map((record) => String(record.id));
  if (ids.length === 0) {
    return changes;
  }

  const localPathById = new Map<string, string>();
  for (let start = 0; start < ids.length; start += SQL_CHUNK_SIZE) {
    const chunk = ids.slice(start, start + SQL_CHUNK_SIZE);
    const rows: { id: string; [key: string]: string | null }[] = await database
      .get(table)
      .query(
        Q.unsafeSqlQuery(
          `SELECT id, ${field} FROM ${table} WHERE id IN (${chunk.map(() => '?').join(', ')})`,
          chunk,
        ),
      )
      .unsafeFetchRaw();
    rows.forEach((row) => {
      const localPath = row[field];
      if (localPath) {
        localPathById.set(row.id, localPath);
      }
    });
  }

  const inject = (records: Record<string, unknown>[]) =>
    records.map((record) => {
      const localPath = localPathById.get(String(record.id));
      if (!localPath) {
        return record;
      }
      return { ...record, [field]: localPath };
    });

  return {
    ...changes,
    [table]: {
      ...tableChanges,
      created: inject(created),
      updated: inject(updated),
      deleted: tableChanges.deleted,
    },
  };
}

async function preserveLocalOfflinePaths(changes: SyncChanges): Promise<SyncChanges> {
  const withAudio = await preserveLocalDevicePaths(
    changes,
    'handover_audios',
    LOCAL_ONLY_HANDOVER_FIELD,
  );
  return preserveLocalDevicePaths(withAudio, 'family_messages', LOCAL_ONLY_FAMILY_CHAT_FIELD);
}

let syncInFlight: Promise<void> | null = null;

const syncedListeners = new Set<(syncedAt: number) => void>();

/** Notified after every successful `syncDatabase()`, whoever triggered it. */
export function onDatabaseSynced(listener: (syncedAt: number) => void): () => void {
  syncedListeners.add(listener);
  return () => syncedListeners.delete(listener);
}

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
              changes: await preserveLocalOfflinePaths(upserts),
              timestamp: response.timestamp,
            };
          },
          pushChanges: async ({ changes, lastPulledAt }) => {
            await pushSync(
              stripPushExcludedTables(
                stripLocalOnlyDeviceFields(changes as SyncChanges),
              ) as Parameters<typeof pushSync>[0],
              lastPulledAt ?? null,
              signal,
            );
          },
        });
        const syncedAt = Date.now();
        syncedListeners.forEach((listener) => listener(syncedAt));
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
