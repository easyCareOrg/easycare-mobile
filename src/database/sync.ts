import { Q } from '@nozbe/watermelondb';
import { synchronize } from '@nozbe/watermelondb/sync';
import { pullSync, pushSync, type SyncChanges } from '@/api/endpoints/sync';
import { isApiError } from '@/api/errors';
import { database } from './index';

const SQL_CHUNK_SIZE = 500;
const LOCAL_ONLY_HANDOVER_FIELD = 'local_audio_path';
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
    // El servidor puede enviar tablas que esta versión de la app aún no conoce: se ignoran en
    // lugar de abortar toda la sincronización (y nunca llegan a Watermelon ni al adaptador).
    if (!Object.hasOwn(database.schema.tables, table)) {
      console.warn(`[sync] Tabla desconocida ignorada: ${table}`);
      continue;
    }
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
function stripLocalOnlyHandoverFields(changes: SyncChanges): SyncChanges {
  const tableChanges = changes.handover_audios;
  if (!tableChanges) {
    return changes;
  }

  const strip = (records: Record<string, unknown>[] | undefined) =>
    (records ?? []).map((record) => {
      const next = { ...record };
      delete next[LOCAL_ONLY_HANDOVER_FIELD];
      return next;
    });

  return {
    ...changes,
    handover_audios: {
      ...tableChanges,
      created: strip(tableChanges.created as Record<string, unknown>[] | undefined),
      updated: strip(tableChanges.updated as Record<string, unknown>[] | undefined),
      deleted: tableChanges.deleted,
    },
  };
}

function stripPushExcludedTables(changes: SyncChanges): SyncChanges {
  const next: SyncChanges = { ...changes };
  for (const table of PUSH_EXCLUDED_TABLES) {
    delete next[table];
  }
  return next;
}

/**
 * Pull payloads omit local_audio_path. Re-inject the device cache path so Watermelon
 * updates do not wipe offline playback files.
 */
async function preserveLocalAudioPaths(changes: SyncChanges): Promise<SyncChanges> {
  const tableChanges = changes.handover_audios;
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
    const rows: { id: string; local_audio_path: string | null }[] = await database
      .get('handover_audios')
      .query(
        Q.unsafeSqlQuery(
          `SELECT id, local_audio_path FROM handover_audios WHERE id IN (${chunk.map(() => '?').join(', ')})`,
          chunk,
        ),
      )
      .unsafeFetchRaw();
    rows.forEach((row) => {
      if (row.local_audio_path) {
        localPathById.set(row.id, row.local_audio_path);
      }
    });
  }

  const inject = (records: Record<string, unknown>[]) =>
    records.map((record) => {
      const localPath = localPathById.get(String(record.id));
      if (!localPath) {
        return record;
      }
      return { ...record, [LOCAL_ONLY_HANDOVER_FIELD]: localPath };
    });

  return {
    ...changes,
    handover_audios: {
      ...tableChanges,
      created: inject(created),
      updated: inject(updated),
      deleted: tableChanges.deleted,
    },
  };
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
              changes: await preserveLocalAudioPaths(upserts),
              timestamp: response.timestamp,
            };
          },
          pushChanges: async ({ changes, lastPulledAt }) => {
            await pushSync(
              stripPushExcludedTables(
                stripLocalOnlyHandoverFields(changes as SyncChanges),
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
