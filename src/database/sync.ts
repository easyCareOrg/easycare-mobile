import { Q, type Model } from '@nozbe/watermelondb';
import { synchronize } from '@nozbe/watermelondb/sync';
import { pullSync, pushSync, type SyncChanges, type SyncTableChanges } from '@/api/endpoints/sync';
import { isApiError } from '@/api/errors';
import {
  BOOTSTRAP_TABLES,
  hasBootstrappedTable,
  markTableBootstrapped,
  markTableSyncedForScope,
  type BootstrapTable,
} from './tableSyncMeta';
import { findVisitsWithInactiveAttendee } from '@/domain/visits';
import { t } from '@/i18n/core';
import { database } from './index';
import {
  collectMedicationLogConflicts,
  injectCanonicalMedicationLogs,
  medicationLogConflictResolver,
  reconcileMedicationLogsByLogicalKey,
  type PendingMedicationCanonical,
  type SyncConflict,
} from './medicationLogSync';
import {
  applyCustomVitalRemapsToLocalVitals,
  collectCustomVitalConflicts,
  injectCanonicalCustomVitalTypes,
  reconcileCustomVitalTypesByLogicalKey,
  remapVitalSignCustomTypeIds,
  type PendingCustomVitalCanonical,
} from './customVitalSync';
import type { CareMembership } from './models';

/** Schema version that introduced care_shifts migration sync (UT850 contract). */
export const CARE_SHIFTS_MIGRATIONS_ENABLED_AT_VERSION = 10;

export type TableSyncScope = {
  userId: string;
  elderlyIds: string[];
};
/** @deprecated Use TableSyncScope. */
export type CareShiftsSyncScope = TableSyncScope;

let tableScopeProvider: (() => TableSyncScope | null) | null = null;

/** SyncProvider registers the signed-in user + elderly scope for per-table meta writes. */
export function setTableSyncScopeProvider(provider: (() => TableSyncScope | null) | null): void {
  tableScopeProvider = provider;
}

/** Kept for existing callers; same provider for every bootstrap table. */
export const setCareShiftsSyncScopeProvider = setTableSyncScopeProvider;

const SQL_CHUNK_SIZE = 500;
const LOCAL_ONLY_HANDOVER_FIELD = 'local_audio_path';
const LOCAL_ONLY_FAMILY_CHAT_FIELD = 'local_media_path';
const LOCAL_ONLY_PRESCRIPTION_SCAN_FIELD = 'local_image_path';
const LOCAL_ONLY_LOGBOOK_ATTACHMENT_FIELD = 'local_file_path';
/** Never pushed: device-only or server-authored tables. */
const PUSH_EXCLUDED_TABLES = new Set(['alert_read_states', 'care_alerts']);
const CACHE_ONLY_REPAIR_TABLES: readonly { table: string; field: string }[] = [
  { table: 'family_messages', field: LOCAL_ONLY_FAMILY_CHAT_FIELD },
  { table: 'logbook_attachments', field: LOCAL_ONLY_LOGBOOK_ATTACHMENT_FIELD },
  { table: 'handover_audios', field: LOCAL_ONLY_HANDOVER_FIELD },
  { table: 'prescription_scans', field: LOCAL_ONLY_PRESCRIPTION_SCAN_FIELD },
];

/**
 * Self-heals synced rows dirtied exclusively by device-only local cache path writes
 * so an older cache write on another member's message/attachment cannot block pushes.
 */
async function repairCacheOnlyDirtyRecords(): Promise<void> {
  const toRepair: Model[] = [];
  for (const { table, field } of CACHE_ONLY_REPAIR_TABLES) {
    if (!Object.hasOwn(database.schema.tables, table)) {
      continue;
    }
    const dirtyRows = await database.get(table).query(Q.where('_status', 'updated')).fetch();
    const allowed = new Set([field, 'updated_at']);
    for (const row of dirtyRows) {
      const changed = (row._raw._changed ?? '')
        .split(',')
        .map((column) => column.trim())
        .filter(Boolean);
      if (changed.length > 0 && changed.every((column) => allowed.has(column))) {
        toRepair.push(row);
      }
    }
  }
  if (toRepair.length === 0) {
    return;
  }
  await database.write(async () => {
    const batch = toRepair.map((row) => {
      const prevUpdatedAt = (row._raw as Record<string, unknown>).updated_at;
      return row.prepareUpdate((r) => {
        r._raw._status = 'synced';
        r._raw._changed = '';
        if (prevUpdatedAt !== undefined) {
          (r._raw as Record<string, unknown>).updated_at = prevUpdatedAt;
        }
      });
    });
    await database.batch(...batch);
  });
}

function isConflictObject(entry: unknown): entry is SyncConflict {
  return typeof entry === 'object' && entry !== null;
}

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
    stripLocalOnlyField(
      stripLocalOnlyField(
        stripLocalOnlyField(changes, 'handover_audios', LOCAL_ONLY_HANDOVER_FIELD),
        'family_messages',
        LOCAL_ONLY_FAMILY_CHAT_FIELD,
      ),
      'prescription_scans',
      LOCAL_ONLY_PRESCRIPTION_SCAN_FIELD,
    ),
    'logbook_attachments',
    LOCAL_ONLY_LOGBOOK_ATTACHMENT_FIELD,
  );
}

function stripPushExcludedTables(changes: SyncChanges): SyncChanges {
  const next: SyncChanges = {};
  for (const [table, tableChanges] of Object.entries(changes)) {
    if (PUSH_EXCLUDED_TABLES.has(table) || !tableChanges) {
      continue;
    }
    const hasChanges =
      (tableChanges.created?.length ?? 0) > 0 ||
      (tableChanges.updated?.length ?? 0) > 0 ||
      (tableChanges.deleted?.length ?? 0) > 0;
    if (!hasChanges) {
      continue;
    }
    next[table] = tableChanges;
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
    const rows = await database
      .get(table)
      .query(Q.where('id', Q.oneOf(chunk)))
      .fetch();
    rows.forEach((row) => {
      const localPath = (row._raw as Record<string, unknown>)[field];
      if (typeof localPath === 'string' && localPath.length > 0) {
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
  const withChat = await preserveLocalDevicePaths(
    withAudio,
    'family_messages',
    LOCAL_ONLY_FAMILY_CHAT_FIELD,
  );
  const withScans = await preserveLocalDevicePaths(
    withChat,
    'prescription_scans',
    LOCAL_ONLY_PRESCRIPTION_SCAN_FIELD,
  );
  return preserveLocalDevicePaths(
    withScans,
    'logbook_attachments',
    LOCAL_ONLY_LOGBOOK_ATTACHMENT_FIELD,
  );
}

/** Local rows the server already knows about (not offline-created). */
async function collectKnownServerIds(table: BootstrapTable): Promise<Set<string>> {
  const rows = await database
    .get(table)
    .query(Q.where('_status', Q.oneOf(['synced', 'updated'])))
    .fetch();
  return new Set(rows.map((row) => row.id));
}

/**
 * Merge a table's snapshot into the incremental changeset.
 * Incremental overwrites by id; explicit deletes win over snapshot upserts.
 * Known local server IDs absent from the snapshot become soft-deletes (revocations /
 * tombstones older than the cursor). Offline `created` IDs are never passed in
 * `knownServerLocalIds`, so they are preserved.
 */
export function mergeTableBootstrap(
  table: BootstrapTable,
  incrementalChanges: SyncChanges,
  snapshotTable: SyncTableChanges,
  knownServerLocalIds: ReadonlySet<string>,
): SyncChanges {
  const byId = new Map<string, Record<string, unknown>>();
  const deleted = new Set<string>();

  for (const record of snapshotTable.created ?? []) {
    byId.set(String(record.id), record);
  }
  for (const record of snapshotTable.updated ?? []) {
    byId.set(String(record.id), record);
  }
  for (const id of snapshotTable.deleted ?? []) {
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

/** care_shifts variant kept for existing callers and tests. */
export function mergeCareShiftsBootstrap(
  incrementalChanges: SyncChanges,
  snapshotCareShifts: SyncTableChanges,
  knownServerLocalIds: ReadonlySet<string>,
): SyncChanges {
  return mergeTableBootstrap(
    'care_shifts',
    incrementalChanges,
    snapshotCareShifts,
    knownServerLocalIds,
  );
}

/**
 * Visits in the push whose attendee was revoked/deactivated (memberships were just pulled).
 * They stay pending locally ("Revisar") instead of making the server reject the whole batch.
 */
async function findHeldVisitIds(changes: SyncChanges): Promise<string[]> {
  const table = changes.visits;
  if (!table) {
    return [];
  }
  const records = [...(table.created ?? []), ...(table.updated ?? [])].map((record) => ({
    id: String(record.id),
    elderlyId: String(record.elderly_id ?? ''),
    attendeeId: String(record.attendee_id ?? ''),
  }));
  if (records.length === 0) {
    return [];
  }
  const elderlyIds = [...new Set(records.map((record) => record.elderlyId))];
  const memberships = await database
    .get<CareMembership>('care_memberships')
    .query(Q.where('elderly_id', Q.oneOf(elderlyIds)))
    .fetch();
  return findVisitsWithInactiveAttendee(
    records,
    memberships.map((m) => ({
      elderlyId: m.elderlyId,
      userId: m.userId,
      status: m.status,
      roles: m.parsedRoles,
    })),
  );
}

function withoutHeldVisits(changes: SyncChanges, heldIds: readonly string[]): SyncChanges {
  const table = changes.visits;
  if (!table || heldIds.length === 0) {
    return changes;
  }
  const held = new Set(heldIds);
  const keep = (records: Record<string, unknown>[] | undefined) =>
    (records ?? []).filter((record) => !held.has(String(record.id)));
  return {
    ...changes,
    visits: { created: keep(table.created), updated: keep(table.updated), deleted: table.deleted },
  };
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
 *
 * From schema v10, a device that already has a sync cursor but has never received a
 * bootstrap table (care_shifts, visits) does a snapshot pull(null) then the real incremental
 * pull(cursor), merging only those tables so historical rows land without resetting the
 * global cursor.
 */
export async function syncDatabase(signal?: AbortSignal): Promise<void> {
  if (syncInFlight) {
    return syncInFlight;
  }

  syncInFlight = (async () => {
    const remoteDeletes = new Map<string, Set<string>>();
    const pendingCanonicalMedicationLogs = new Map<string, PendingMedicationCanonical>();
    const pendingCanonicalCustomVitals = new Map<string, PendingCustomVitalCanonical>();
    const pendingCanonicalTimeEntries = new Map<string, Record<string, unknown>>();
    const remappedCustomVitalTypeIds = new Map<string, string>();
    const scopeAtStart = tableScopeProvider?.() ?? null;
    const receivedTables = new Set<BootstrapTable>();
    if (!signal?.aborted) {
      await repairCacheOnlyDirtyRecords();
    }
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        await synchronize({
          database,
          sendCreatedAsUpdated: true,
          migrationsEnabledAtVersion: CARE_SHIFTS_MIGRATIONS_ENABLED_AT_VERSION,
          conflictResolver: medicationLogConflictResolver as never,
          pullChanges: async ({ lastPulledAt, migration }) => {
            if (signal?.aborted) throw new Error(t('errors:sync.cancelled'));
            const migrationTables = migration?.tables ?? [];
            const tablesToBootstrap: BootstrapTable[] = [];
            if (lastPulledAt != null) {
              for (const table of BOOTSTRAP_TABLES) {
                if (migrationTables.includes(table) || !(await hasBootstrappedTable(table))) {
                  tablesToBootstrap.push(table);
                }
              }
            }

            let changes: SyncChanges;
            let timestamp: number;

            if (tablesToBootstrap.length > 0 && lastPulledAt != null) {
              // Capture before either pull so retries with leftover local rows still reconcile.
              const knownIds = new Map<BootstrapTable, Set<string>>();
              for (const table of tablesToBootstrap) {
                knownIds.set(table, await collectKnownServerIds(table));
              }
              const snapshot = await pullSync(null, signal);
              if (signal?.aborted) throw new Error(t('errors:sync.cancelled'));
              const incremental = await pullSync(lastPulledAt, signal);
              changes = incremental.changes;
              for (const table of BOOTSTRAP_TABLES) {
                if (!tablesToBootstrap.includes(table)) {
                  if (Object.prototype.hasOwnProperty.call(incremental.changes, table)) {
                    receivedTables.add(table);
                  }
                  continue;
                }
                // Omitted table is not the same as empty: skip reconcile/mark for it.
                if (Object.prototype.hasOwnProperty.call(snapshot.changes, table)) {
                  receivedTables.add(table);
                  changes = mergeTableBootstrap(
                    table,
                    changes,
                    snapshot.changes[table],
                    knownIds.get(table) ?? new Set(),
                  );
                }
              }
              // Cursor advances only with the incremental timestamp, never the snapshot's.
              timestamp = incremental.timestamp;
            } else {
              const response = await pullSync(lastPulledAt ?? null, signal);
              // Backend always returns registered tables in-scope; omission means unknown/legacy.
              for (const table of BOOTSTRAP_TABLES) {
                if (Object.prototype.hasOwnProperty.call(response.changes, table)) {
                  receivedTables.add(table);
                }
              }
              changes = response.changes;
              timestamp = response.timestamp;
            }

            for (const [table, ids] of remoteDeletes) {
              const tableChanges = changes[table] ?? { created: [], updated: [], deleted: [] };
              changes[table] = {
                created: tableChanges.created.filter((record) => !ids.has(String(record.id))),
                updated: tableChanges.updated.filter((record) => !ids.has(String(record.id))),
                deleted: [...new Set([...tableChanges.deleted, ...ids])],
              };
            }

            const scopeNow = tableScopeProvider?.() ?? null;
            const scopeStillValid =
              scopeAtStart === null ||
              (scopeNow !== null &&
                scopeNow.userId === scopeAtStart.userId &&
                scopeAtStart.elderlyIds.every((id) => scopeNow.elderlyIds.includes(id)));
            changes = injectCanonicalMedicationLogs(changes, pendingCanonicalMedicationLogs, {
              scopeStillValid,
            });
            changes = await reconcileMedicationLogsByLogicalKey(changes);
            changes = injectCanonicalCustomVitalTypes(
              changes,
              pendingCanonicalCustomVitals,
              remappedCustomVitalTypeIds,
              { scopeStillValid },
            );
            changes = await reconcileCustomVitalTypesByLogicalKey(
              changes,
              remappedCustomVitalTypeIds,
            );
            if (scopeStillValid && pendingCanonicalTimeEntries.size > 0) {
              const existingTime = changes.time_entries ?? {
                created: [],
                updated: [],
                deleted: [],
              };
              const presentIds = new Set(
                [...(existingTime.created ?? []), ...(existingTime.updated ?? [])].map((r) =>
                  String(r.id),
                ),
              );
              const extras = [...pendingCanonicalTimeEntries.values()].filter(
                (r) => !presentIds.has(String(r.id)),
              );
              if (extras.length > 0) {
                changes = {
                  ...changes,
                  time_entries: {
                    created: existingTime.created ?? [],
                    updated: [...(existingTime.updated ?? []), ...extras],
                    deleted: existingTime.deleted ?? [],
                  },
                };
              }
            }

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
              changes: await preserveLocalOfflinePaths(upserts),
              timestamp,
            };
          },
          pushChanges: async ({ changes: pushChangesPayload, lastPulledAt }) => {
            const localChanges = pushChangesPayload as SyncChanges;
            const heldVisitIds = await findHeldVisitIds(localChanges);
            const outboundChanges = remapVitalSignCustomTypeIds(
              withoutHeldVisits(localChanges, heldVisitIds),
              remappedCustomVitalTypeIds,
            );
            await pushSync(
              stripPushExcludedTables(stripLocalOnlyDeviceFields(outboundChanges)) as Parameters<
                typeof pushSync
              >[0],
              lastPulledAt ?? null,
              signal,
            );
            // Held visits stay pending locally; everything else is marked as synced.
            return heldVisitIds.length > 0
              ? { experimentalRejectedIds: { visits: heldVisitIds } }
              : undefined;
          },
        });
        await applyCustomVitalRemapsToLocalVitals(remappedCustomVitalTypeIds);
        const syncedAt = Date.now();
        // Persist per-table download meta BEFORE notifying hooks (avoids "sin datos" flash).
        for (const table of receivedTables) {
          await markTableBootstrapped(table);
          const scopeNow = tableScopeProvider?.() ?? null;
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
              await markTableSyncedForScope(table, scopeNow.userId, safeIds, syncedAt);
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

        const conflicts = details.conflicts.filter(isConflictObject);

        const noticeScope =
          scopeAtStart && scopeAtStart.elderlyIds.length === 1
            ? { userId: scopeAtStart.userId, elderlyId: scopeAtStart.elderlyIds[0] }
            : tableScopeProvider?.() && (tableScopeProvider()?.elderlyIds.length ?? 0) === 1
              ? {
                  userId: tableScopeProvider()!.userId,
                  elderlyId: tableScopeProvider()!.elderlyIds[0],
                }
              : null;

        collectMedicationLogConflicts(
          conflicts,
          remoteDeletes,
          pendingCanonicalMedicationLogs,
          noticeScope,
        );
        collectCustomVitalConflicts(conflicts, pendingCanonicalCustomVitals);

        for (const conflict of conflicts) {
          if (conflict.table === 'medication_logs' || conflict.table === 'custom_vital_types') {
            continue;
          }
          if (
            conflict.table === 'time_entries' &&
            conflict.canonical &&
            typeof conflict.canonical === 'object' &&
            !Array.isArray(conflict.canonical)
          ) {
            const canonical = conflict.canonical as Record<string, unknown>;
            if (typeof canonical.id === 'string') {
              pendingCanonicalTimeEntries.set(canonical.id, canonical);
            }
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
