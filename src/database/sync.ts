import { Q } from '@nozbe/watermelondb';
import { synchronize } from '@nozbe/watermelondb/sync';
import { pullSync, pushSync, type SyncChanges, type SyncTableChanges } from '@/api/endpoints/sync';
import { isApiError } from '@/api/errors';
import {
  hasBootstrappedCareShifts,
  markCareShiftsBootstrapped,
  markCareShiftsSyncedForScope,
} from './careShiftsSyncMeta';
import { database } from './index';
import {
  collectMedicationLogConflicts,
  injectCanonicalMedicationLogs,
  medicationLogConflictResolver,
  reconcileMedicationLogsByLogicalKey,
  type PendingMedicationCanonical,
  type SyncConflict,
} from './medicationLogSync';

/** Schema version that introduced care_shifts migration sync (UT850 contract). */
export const CARE_SHIFTS_MIGRATIONS_ENABLED_AT_VERSION = 10;

export type CareShiftsSyncScope = {
  userId: string;
  elderlyIds: string[];
};

let careShiftsScopeProvider: (() => CareShiftsSyncScope | null) | null = null;

/** SyncProvider registers the signed-in user + elderly scope for care_shifts meta writes. */
export function setCareShiftsSyncScopeProvider(
  provider: (() => CareShiftsSyncScope | null) | null,
): void {
  careShiftsScopeProvider = provider;
}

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

/** Local rows the server already knows about (not offline-created). */
async function collectKnownServerCareShiftIds(): Promise<Set<string>> {
  const rows = await database
    .get('care_shifts')
    .query(Q.where('_status', Q.oneOf(['synced', 'updated'])))
    .fetch();
  return new Set(rows.map((row) => row.id));
}

/**
 * Merge snapshot care_shifts into the incremental changeset.
 * Incremental overwrites by id; explicit deletes win over snapshot upserts.
 * Known local server IDs absent from the snapshot become soft-deletes (revocations /
 * tombstones older than the cursor). Offline `created` IDs are never passed in
 * `knownServerLocalIds`, so they are preserved.
 */
export function mergeCareShiftsBootstrap(
  incrementalChanges: SyncChanges,
  snapshotCareShifts: SyncTableChanges,
  knownServerLocalIds: ReadonlySet<string>,
): SyncChanges {
  const byId = new Map<string, Record<string, unknown>>();
  const deleted = new Set<string>();

  for (const record of snapshotCareShifts.created ?? []) {
    byId.set(String(record.id), record);
  }
  for (const record of snapshotCareShifts.updated ?? []) {
    byId.set(String(record.id), record);
  }
  for (const id of snapshotCareShifts.deleted ?? []) {
    const sid = String(id);
    deleted.add(sid);
    byId.delete(sid);
  }

  const presentInSnapshot = new Set<string>([...byId.keys(), ...deleted]);
  for (const id of knownServerLocalIds) {
    if (!presentInSnapshot.has(id)) {
      deleted.add(id);
    }
  }

  const incremental = incrementalChanges.care_shifts;
  if (incremental) {
    for (const record of incremental.created ?? []) {
      const id = String(record.id);
      deleted.delete(id);
      byId.set(id, record);
    }
    for (const record of incremental.updated ?? []) {
      const id = String(record.id);
      deleted.delete(id);
      byId.set(id, record);
    }
    for (const id of incremental.deleted ?? []) {
      const sid = String(id);
      deleted.add(sid);
      byId.delete(sid);
    }
  }

  return {
    ...incrementalChanges,
    care_shifts: {
      created: [...byId.values()],
      updated: [],
      deleted: [...deleted],
    },
  };
}

export {
  reconcileMedicationLogsByLogicalKey,
  injectCanonicalMedicationLogs,
} from './medicationLogSync';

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
 *
 * From schema v10, a device that already has a sync cursor but has never received
 * care_shifts does a normal snapshot pull(null) then the real incremental pull(cursor),
 * merging only care_shifts so historical rows land without resetting the global cursor.
 */
export async function syncDatabase(signal?: AbortSignal): Promise<void> {
  if (syncInFlight) {
    return syncInFlight;
  }

  syncInFlight = (async () => {
    const remoteDeletes = new Map<string, Set<string>>();
    const pendingCanonicalMedicationLogs = new Map<string, PendingMedicationCanonical>();
    const scopeAtStart = careShiftsScopeProvider?.() ?? null;
    let careShiftsReceived = false;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        await synchronize({
          database,
          sendCreatedAsUpdated: true,
          migrationsEnabledAtVersion: CARE_SHIFTS_MIGRATIONS_ENABLED_AT_VERSION,
          conflictResolver: medicationLogConflictResolver as never,
          pullChanges: async ({ lastPulledAt, migration }) => {
            if (signal?.aborted) throw new Error('Sincronización cancelada.');
            const migrationTables = migration?.tables ?? [];
            const needsCareShiftsBootstrap =
              migrationTables.includes('care_shifts') ||
              (lastPulledAt != null && !(await hasBootstrappedCareShifts()));

            let changes: SyncChanges;
            let timestamp: number;

            if (needsCareShiftsBootstrap && lastPulledAt != null) {
              // Capture before either pull so retries with leftover local rows still reconcile.
              const knownServerLocalIds = await collectKnownServerCareShiftIds();
              const snapshot = await pullSync(null, signal);
              if (signal?.aborted) throw new Error('Sincronización cancelada.');
              const incremental = await pullSync(lastPulledAt, signal);
              const snapshotHasTable = Object.prototype.hasOwnProperty.call(
                snapshot.changes,
                'care_shifts',
              );
              // Omitted table ≠ empty: skip reconcile/mark; keep incremental as-is.
              if (snapshotHasTable) {
                careShiftsReceived = true;
                changes = mergeCareShiftsBootstrap(
                  incremental.changes,
                  snapshot.changes.care_shifts,
                  knownServerLocalIds,
                );
              } else {
                changes = incremental.changes;
              }
              // Cursor advances only with the incremental timestamp — never the snapshot's.
              timestamp = incremental.timestamp;
            } else {
              const response = await pullSync(lastPulledAt ?? null, signal);
              // Backend always returns registered tables in-scope; omission means unknown/legacy.
              if (Object.prototype.hasOwnProperty.call(response.changes, 'care_shifts')) {
                careShiftsReceived = true;
              }
              changes = response.changes;
              timestamp = response.timestamp;
            }

            // A deleted server row may predate our cursor. A 409 supplies its authorized tombstone.
            for (const [table, ids] of remoteDeletes) {
              const tableChanges = changes[table] ?? { created: [], updated: [], deleted: [] };
              changes[table] = {
                created: tableChanges.created.filter((record) => !ids.has(String(record.id))),
                updated: tableChanges.updated.filter((record) => !ids.has(String(record.id))),
                deleted: [...new Set([...tableChanges.deleted, ...ids])],
              };
            }

            const scopeNow = careShiftsScopeProvider?.() ?? null;
            const scopeStillValid =
              scopeAtStart === null ||
              (scopeNow !== null &&
                scopeNow.userId === scopeAtStart.userId &&
                scopeAtStart.elderlyIds.every((id) => scopeNow.elderlyIds.includes(id)));
            changes = injectCanonicalMedicationLogs(changes, pendingCanonicalMedicationLogs, {
              scopeStillValid,
            });
            changes = await reconcileMedicationLogsByLogicalKey(changes);

            const guarded = await dropCreatedPendingDelete(changes);
            // Server timestamps can echo our acknowledged creations on the next pull.
            // WatermelonDB's upsert mode accepts that echo without duplicate-create errors.
            const upserts = Object.fromEntries(
              Object.entries(guarded).map(([table, tableChanges]) => [
                table,
                {
                  created: [],
                  updated: [...tableChanges.created, ...tableChanges.updated],
                  deleted: tableChanges.deleted,
                },
              ]),
            );
            return {
              changes: await preserveLocalAudioPaths(upserts),
              timestamp,
            };
          },
          pushChanges: async ({ changes: pushChangesPayload, lastPulledAt }) => {
            await pushSync(
              stripPushExcludedTables(
                stripLocalOnlyHandoverFields(pushChangesPayload as SyncChanges),
              ) as Parameters<typeof pushSync>[0],
              lastPulledAt ?? null,
              signal,
            );
          },
        });
        const syncedAt = Date.now();
        // Persist care_shifts download meta BEFORE notifying hooks (avoids "sin datos" flash).
        if (careShiftsReceived) {
          await markCareShiftsBootstrapped();
          const scopeNow = careShiftsScopeProvider?.() ?? null;
          if (scopeNow && scopeNow.elderlyIds.length > 0) {
            let safeIds: string[] = [];
            if (scopeAtStart === null) {
              // First sync / provider not ready at start: stamp the live scope so the
              // first empty calendar is not stuck as "never downloaded".
              safeIds = [...scopeNow.elderlyIds];
            } else if (scopeAtStart.userId === scopeNow.userId) {
              // Only elderlies present for the whole pull — not circles added mid-flight.
              const atStart = new Set(scopeAtStart.elderlyIds);
              safeIds = scopeNow.elderlyIds.filter((id) => atStart.has(id));
            }
            if (safeIds.length > 0) {
              await markCareShiftsSyncedForScope(scopeNow.userId, safeIds, syncedAt);
            }
          }
        }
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

        const noticeScope =
          scopeAtStart && scopeAtStart.elderlyIds.length === 1
            ? { userId: scopeAtStart.userId, elderlyId: scopeAtStart.elderlyIds[0] }
            : careShiftsScopeProvider?.() && (careShiftsScopeProvider()?.elderlyIds.length ?? 0) === 1
              ? {
                  userId: careShiftsScopeProvider()!.userId,
                  elderlyId: careShiftsScopeProvider()!.elderlyIds[0],
                }
              : null;

        collectMedicationLogConflicts(
          details.conflicts as SyncConflict[],
          remoteDeletes,
          pendingCanonicalMedicationLogs,
          noticeScope,
        );

        for (const conflict of details.conflicts as SyncConflict[]) {
          if (conflict.table === 'medication_logs') {
            continue;
          }
          const { table, id, deleted } = conflict;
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
