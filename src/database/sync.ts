import { Q } from '@nozbe/watermelondb';
import { synchronize } from '@nozbe/watermelondb/sync';
import { pullSync, pushSync, type SyncChanges, type SyncTableChanges } from '@/api/endpoints/sync';
import { isApiError } from '@/api/errors';
import {
  hasBootstrappedCareShifts,
  markCareShiftsBootstrapped,
  markCareShiftsSyncedForScope,
} from './careShiftsSyncMeta';
import {
  hasBootstrappedCareVisits,
  hasHydratedCareVisits,
  markCareVisitsBootstrapped,
  markCareVisitsHydrated,
  markCareVisitsSyncedForScope,
} from './careVisitsSyncMeta';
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

/** Schema version that introduced care_visits migration sync (UT1439 contract). */
export const CARE_VISITS_MIGRATIONS_ENABLED_AT_VERSION = 11;

export type CareScopedSyncScope = {
  userId: string;
  elderlyIds: string[];
};

/** @deprecated Prefer CareScopedSyncScope — kept for existing imports. */
export type CareShiftsSyncScope = CareScopedSyncScope;

let careScopeProvider: (() => CareScopedSyncScope | null) | null = null;

/** SyncProvider registers the signed-in user + elderly scope for care_* meta writes. */
export function setCareShiftsSyncScopeProvider(
  provider: (() => CareScopedSyncScope | null) | null,
): void {
  careScopeProvider = provider;
}

const SQL_CHUNK_SIZE = 500;
const LOCAL_ONLY_HANDOVER_FIELD = 'local_audio_path';
/** Never pushed: device-only or server-authored tables. */
const PUSH_EXCLUDED_TABLES = new Set(['alert_read_states', 'care_alerts']);

async function dropCreatedPendingDelete(changes: SyncChanges): Promise<SyncChanges> {
  const result: SyncChanges = {};

  for (const [table, tableChanges] of Object.entries(changes)) {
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

async function collectKnownServerIds(table: 'care_shifts' | 'care_visits'): Promise<Set<string>> {
  const rows = await database
    .get(table)
    .query(Q.where('_status', Q.oneOf(['synced', 'updated'])))
    .fetch();
  return new Set(rows.map((row) => row.id));
}

export function mergeScopedTableBootstrap(
  incrementalChanges: SyncChanges,
  table: 'care_shifts' | 'care_visits',
  snapshotRows: SyncTableChanges,
  knownServerLocalIds: ReadonlySet<string>,
): SyncChanges {
  const byId = new Map<string, Record<string, unknown>>();
  const deleted = new Set<string>();

  for (const record of snapshotRows.created ?? []) {
    byId.set(String(record.id), record);
  }
  for (const record of snapshotRows.updated ?? []) {
    byId.set(String(record.id), record);
  }
  for (const id of snapshotRows.deleted ?? []) {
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

  const incremental = incrementalChanges[table];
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
    [table]: {
      created: [...byId.values()],
      updated: [],
      deleted: [...deleted],
    },
  };
}

/** @deprecated Use mergeScopedTableBootstrap('care_shifts', …). */
export function mergeCareShiftsBootstrap(
  incrementalChanges: SyncChanges,
  snapshotCareShifts: SyncTableChanges,
  knownServerLocalIds: ReadonlySet<string>,
): SyncChanges {
  return mergeScopedTableBootstrap(
    incrementalChanges,
    'care_shifts',
    snapshotCareShifts,
    knownServerLocalIds,
  );
}

export {
  reconcileMedicationLogsByLogicalKey,
  injectCanonicalMedicationLogs,
} from './medicationLogSync';

function markScopedMeta(
  received: boolean,
  markBootstrapped: () => Promise<void>,
  markSynced: (userId: string, elderlyIds: string[], syncedAt: number) => Promise<void>,
  scopeAtStart: CareScopedSyncScope | null,
  syncedAt: number,
  stampScope: boolean,
): Promise<void> {
  if (!received) {
    return Promise.resolve();
  }
  return (async () => {
    await markBootstrapped();
    if (!stampScope) {
      return;
    }
    const scopeNow = careScopeProvider?.() ?? null;
    if (!scopeNow || scopeNow.elderlyIds.length === 0) {
      return;
    }
    let safeIds: string[] = [];
    if (scopeAtStart === null) {
      safeIds = [...scopeNow.elderlyIds];
    } else if (scopeAtStart.userId === scopeNow.userId) {
      const atStart = new Set(scopeAtStart.elderlyIds);
      safeIds = scopeNow.elderlyIds.filter((id) => atStart.has(id));
    }
    if (safeIds.length > 0) {
      await markSynced(scopeNow.userId, safeIds, syncedAt);
    }
  })();
}

let syncInFlight: Promise<void> | null = null;

const syncedListeners = new Set<(syncedAt: number) => void>();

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
    const pendingCanonicalMedicationLogs = new Map<string, PendingMedicationCanonical>();
    const scopeAtStart = careScopeProvider?.() ?? null;
    let careShiftsReceived = false;
    let careVisitsReceived = false;
    let careVisitsProbeSettled = false;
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
            const needsCareVisitsBootstrap =
              migrationTables.includes('care_visits') ||
              (lastPulledAt != null && !(await hasBootstrappedCareVisits()));
            const needsScopedBootstrap = needsCareShiftsBootstrap || needsCareVisitsBootstrap;

            let changes: SyncChanges;
            let timestamp: number;

            if (needsScopedBootstrap && lastPulledAt != null) {
              const knownShiftIds = needsCareShiftsBootstrap
                ? await collectKnownServerIds('care_shifts')
                : new Set<string>();
              const knownVisitIds = needsCareVisitsBootstrap
                ? await collectKnownServerIds('care_visits')
                : new Set<string>();
              const snapshot = await pullSync(null, signal);
              if (signal?.aborted) throw new Error('Sincronización cancelada.');
              const incremental = await pullSync(lastPulledAt, signal);
              changes = incremental.changes;

              if (
                needsCareShiftsBootstrap &&
                Object.prototype.hasOwnProperty.call(snapshot.changes, 'care_shifts')
              ) {
                careShiftsReceived = true;
                changes = mergeScopedTableBootstrap(
                  changes,
                  'care_shifts',
                  snapshot.changes.care_shifts,
                  knownShiftIds,
                );
              } else if (Object.prototype.hasOwnProperty.call(incremental.changes, 'care_shifts')) {
                careShiftsReceived = true;
              }

              const snapshotHasVisits = Object.prototype.hasOwnProperty.call(
                snapshot.changes,
                'care_visits',
              );
              const incrementalHasVisits = Object.prototype.hasOwnProperty.call(
                incremental.changes,
                'care_visits',
              );
              if (needsCareVisitsBootstrap && snapshotHasVisits) {
                careVisitsReceived = true;
                changes = mergeScopedTableBootstrap(
                  changes,
                  'care_visits',
                  snapshot.changes.care_visits,
                  knownVisitIds,
                );
              } else if (incrementalHasVisits) {
                careVisitsReceived = true;
              } else if (needsCareVisitsBootstrap) {
                // Legacy server omits care_visits: settle bootstrap once, then stay incremental.
                careVisitsProbeSettled = true;
              }

              timestamp = incremental.timestamp;
            } else {
              const response = await pullSync(lastPulledAt ?? null, signal);
              changes = response.changes;
              timestamp = response.timestamp;

              if (Object.prototype.hasOwnProperty.call(response.changes, 'care_shifts')) {
                careShiftsReceived = true;
              }

              if (Object.prototype.hasOwnProperty.call(response.changes, 'care_visits')) {
                careVisitsReceived = true;
                // Server upgraded after an omit-settled bootstrap: snapshot visits once,
                // then keep this incremental cursor.
                if (lastPulledAt != null && !(await hasHydratedCareVisits())) {
                  const knownVisitIds = await collectKnownServerIds('care_visits');
                  const snapshot = await pullSync(null, signal);
                  if (signal?.aborted) throw new Error('Sincronización cancelada.');
                  if (Object.prototype.hasOwnProperty.call(snapshot.changes, 'care_visits')) {
                    changes = mergeScopedTableBootstrap(
                      changes,
                      'care_visits',
                      snapshot.changes.care_visits,
                      knownVisitIds,
                    );
                  }
                }
              }
            }

            for (const [table, ids] of remoteDeletes) {
              const tableChanges = changes[table] ?? { created: [], updated: [], deleted: [] };
              changes[table] = {
                created: tableChanges.created.filter((record) => !ids.has(String(record.id))),
                updated: tableChanges.updated.filter((record) => !ids.has(String(record.id))),
                deleted: [...new Set([...tableChanges.deleted, ...ids])],
              };
            }

            const scopeNow = careScopeProvider?.() ?? null;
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
        await markScopedMeta(
          careShiftsReceived,
          markCareShiftsBootstrapped,
          markCareShiftsSyncedForScope,
          scopeAtStart,
          syncedAt,
          true,
        );
        if (careVisitsReceived) {
          await markScopedMeta(
            true,
            markCareVisitsHydrated,
            markCareVisitsSyncedForScope,
            scopeAtStart,
            syncedAt,
            true,
          );
        } else if (careVisitsProbeSettled) {
          await markCareVisitsBootstrapped();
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
            : careScopeProvider?.() && (careScopeProvider()?.elderlyIds.length ?? 0) === 1
              ? {
                  userId: careScopeProvider()!.userId,
                  elderlyId: careScopeProvider()!.elderlyIds[0],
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
