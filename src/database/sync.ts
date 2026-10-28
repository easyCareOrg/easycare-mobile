import { Q } from '@nozbe/watermelondb';
import { synchronize } from '@nozbe/watermelondb/sync';
import { pullSync, pushSync, type SyncChanges } from '@/api/endpoints/sync';
import { database } from './index';

const SQL_CHUNK_SIZE = 500;
const LOCAL_ONLY_HANDOVER_FIELD = 'local_audio_path';

/**
 * Sanitiza los cambios recibidos del servidor en el pull:
 * 1. Si un registro viene como "created" pero en local está marcado como 'deleted',
 *    se descarta para que el push posterior aplique la baja en el servidor.
 * 2. Si un registro viene como "created" pero ya existe en la base de datos local
 *    (p. ej. tareas diarias con ID determinista generadas antes del sync, o registros
 *    preexistentes tras un re-login), se mueve a "updated". Esto evita el error de
 *    diagnóstico de WatermelonDB ("Server wants client to create record X, but it
 *    already exists locally") y permite que WatermelonDB lo actualice y fusione limpiamente.
 */
async function sanitizeRemoteChanges(changes: SyncChanges): Promise<SyncChanges> {
  const result: SyncChanges = {};

  for (const [table, tableChanges] of Object.entries(changes)) {
    const created = tableChanges.created ?? [];
    if (created.length === 0) {
      result[table] = tableChanges;
      continue;
    }

    const ids = created.map((record) => String(record.id));
    const localStatusById = new Map<string, string>();

    for (let start = 0; start < ids.length; start += SQL_CHUNK_SIZE) {
      const chunk = ids.slice(start, start + SQL_CHUNK_SIZE);
      const rows: { id: string; _status: string }[] = await database
        .get(table)
        .query(
          Q.unsafeSqlQuery(
            `SELECT id, _status FROM ${table} WHERE id IN (${chunk.map(() => '?').join(', ')})`,
            chunk,
          ),
        )
        .unsafeFetchRaw();
      rows.forEach((row) => localStatusById.set(row.id, row._status));
    }

    const trulyCreated: Record<string, unknown>[] = [];
    const movedToUpdated: Record<string, unknown>[] = [];

    for (const record of created) {
      const localStatus = localStatusById.get(String(record.id));
      if (localStatus === 'deleted') {
        // Pending local delete: drop so push can apply it to the server
        continue;
      }
      if (localStatus !== undefined) {
        // Already exists locally: treat as update to avoid Watermelon diagnostic error
        movedToUpdated.push(record);
      } else {
        trulyCreated.push(record);
      }
    }

    const updatedMap = new Map<string, Record<string, unknown>>();
    for (const record of tableChanges.updated ?? []) {
      updatedMap.set(String(record.id), record);
    }
    for (const record of movedToUpdated) {
      updatedMap.set(String(record.id), record);
    }

    result[table] = {
      ...tableChanges,
      created: trulyCreated,
      updated: Array.from(updatedMap.values()),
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
        const sanitized = await sanitizeRemoteChanges(response.changes);
        return {
          changes: await preserveLocalAudioPaths(sanitized),
          timestamp: response.timestamp,
        };
      },
      pushChanges: async ({ changes, lastPulledAt }) => {
        await pushSync(
          stripLocalOnlyHandoverFields(changes as SyncChanges) as Parameters<typeof pushSync>[0],
          lastPulledAt ?? null,
        );
      },
    });
  })().finally(() => {
    syncInFlight = null;
  });

  return syncInFlight;
}
